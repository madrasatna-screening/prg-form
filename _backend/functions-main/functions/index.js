/* Telegram notifications for the PRG screening form.
   Fires whenever a document in `submissions` is created or its status changes. */
const { onDocumentWritten } = require("firebase-functions/v2/firestore");
const { defineSecret } = require("firebase-functions/params");

const BOT_TOKEN = defineSecret("TELEGRAM_BOT_TOKEN");
const CHAT_ID = defineSecret("TELEGRAM_CHAT_ID");

// must match the location of the Firestore database (check it in the Firebase console)
const REGION = "europe-west1";

const esc = s => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// RLM marks at both ends of every line keep each line right-to-left,
// even when it ends with a number (e.g. "مدرستنا 2").
const RLM = "\u200F";
const out = lines => lines.filter(Boolean).map(l => RLM + l + RLM).join("\n");

function buildMessage(before, after) {
  // submissions saved from the dev/test site carry env: "dev" and get a 🧪 marker
  const test = after.env === "dev" ? "🧪 " : "";
  const head = (icon, title) => test + icon + " <b>" + title + "</b>";
  const body = [
    "الكود: <code>" + esc(after.code) + "</code>",
    // channel before producer: a message that ends with a number ("مدرستنا 1") gets its last line flipped by Telegram
    after.channel ? "القناة: " + esc(after.channel) : "",
    after.producer ? "المنتج: " + esc(after.producer) : "",
  ];
  if (!before) return out([head("📥", "تسليم جديد"), ...body]);
  if (before.status === after.status) return null;
  const rev = after.lastReviewerName ? "المشاهد: " + esc(after.lastReviewerName) : "";
  switch (after.status) {
    case "submitted":
      return out([head("📥", "تسليم جديد"), ...body]);
    case "fixed":
      return out([head("🔄", "المنتج عدّل وسلّم تاني"), ...body]);
    case "changes":
      return out([head("📝", "فيه ملاحظات على الحلقة"), ...body, rev]);
    case "approved":
      return out([head("✅", "صالحة للإذاعة"), ...body, rev]);
    default:
      return null;
  }
}

exports.notifyTelegram = onDocumentWritten(
  { document: "submissions/{id}", region: REGION, secrets: [BOT_TOKEN, CHAT_ID] },
  async event => {
    const before = event.data.before.exists ? event.data.before.data() : null;
    const after = event.data.after.exists ? event.data.after.data() : null;
    if (!after) return; // deleted
    const text = buildMessage(before, after);
    if (!text) return;
    const res = await fetch("https://api.telegram.org/bot" + BOT_TOKEN.value() + "/sendMessage", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: CHAT_ID.value(), text, parse_mode: "HTML", disable_web_page_preview: true }),
    });
    // an Error (with its stack) reaches Error Reporting, which e-mails the admin the first time it happens
    if (!res.ok) console.error(new Error("telegram failed " + res.status + ": " + (await res.text()).slice(0, 300)));
  }
);

/* ---------- admin: give a user a new temporary password ----------
   Called from the admin page («المستخدمين» ← «تعديل»). Only admin@prg.local may call it.
   The user must change the temporary password the next time they sign in (mustChange). */
const { onCall, HttpsError } = require("firebase-functions/v2/https");
const admin = require("firebase-admin");
if (!admin.apps.length) admin.initializeApp();
const ADMIN_EMAIL = "admin@prg.local";

exports.adminSetPassword = onCall({ region: REGION }, async req => {
  if (!req.auth || req.auth.token.email !== ADMIN_EMAIL) throw new HttpsError("permission-denied", "admin only");
  const uid = String((req.data && req.data.uid) || "");
  const password = String((req.data && req.data.password) || "");
  if (!uid) throw new HttpsError("invalid-argument", "no user");
  if (password.length < 6) throw new HttpsError("invalid-argument", "password too short");
  const user = await admin.auth().getUser(uid);
  if (user.email === ADMIN_EMAIL) throw new HttpsError("permission-denied", "not for the admin account");
  await admin.auth().updateUser(uid, { password });
  await admin.firestore().doc("allowed/" + uid).set(
    { mustChange: true, pwResetAt: admin.firestore.FieldValue.serverTimestamp() }, { merge: true });
  return { ok: true };
});

/* ---------- admin: add a user («المستخدمين» ← «إضافة») ----------
   Accounts are made here, not in the page, so sign-up can stay closed in Firebase Authentication
   (nobody can make an account with the site's key). Only admin@prg.local may call it.
   A name that belonged to a stopped user (no allowed doc) comes back with the new password;
   a name of an active user is refused (its password is changed from «تعديل» instead). */
const ROLES = ["producer", "library", "shoot", "sproducer", "sscreener", "spostproducer", "editor"];
exports.adminCreateUser = onCall({ region: REGION }, async req => {
  if (!req.auth || req.auth.token.email !== ADMIN_EMAIL) throw new HttpsError("permission-denied", "admin only");
  const d = req.data || {};
  const username = String(d.username || "").trim().toLowerCase();
  const password = String(d.password || "");
  const displayName = String(d.displayName || "").trim().replace(/\s+/g, " ").slice(0, 80);
  const role = String(d.role || "");
  if (!/^[a-z0-9._-]{3,30}$/.test(username) || username === "admin") throw new HttpsError("invalid-argument", "bad username");
  if (password.length < 6) throw new HttpsError("invalid-argument", "password too short");
  if (!ROLES.includes(role)) throw new HttpsError("invalid-argument", "bad role");
  const email = username + "@prg.local", db = admin.firestore();
  let user = null, again = false;
  try { user = await admin.auth().getUserByEmail(email); }
  catch (e) { if (e.code !== "auth/user-not-found") throw e; }
  if (user) {
    if ((await db.doc("allowed/" + user.uid).get()).exists) throw new HttpsError("already-exists", "active user");
    await admin.auth().updateUser(user.uid, { password, disabled: false });
    again = true;
  } else {
    user = await admin.auth().createUser({ email, password });
  }
  await db.doc("allowed/" + user.uid).set({
    username, displayName, role, createdAt: admin.firestore.FieldValue.serverTimestamp(), mustChange: true });
  return { uid: user.uid, again };
});

/* ---------- which shot episodes were delivered: delivered/{code~term} ----------
   One small doc per episode code and term, kept by the server from the submissions,
   so every montage producer's shooting dashboard can show «تم التسليم» without
   reading other people's deliveries. live = from the real site, dev = from the test site. */
const T1 = "التيرم الأول";
const normTerm = t => String(t || T1).replace(/^الترم/, "التيرم");
const termKey = t => { t = normTerm(t); return t === "التيرم الثاني" ? "T2" : t === "الصيف" ? "S" : "T1"; };
const delKey = (code, term) => encodeURIComponent(String(code)) + "~" + termKey(term);
const msOf = x => (x.ts && x.ts.toMillis ? x.ts.toMillis() : 0);
const delDoc = g => ({ code: g.code, term: normTerm(g.term), live: g.live, dev: g.dev,
  at: g.at ? admin.firestore.Timestamp.fromMillis(g.at) : admin.firestore.FieldValue.serverTimestamp() });

async function refreshDelivered(code, term) {
  const db = admin.firestore();
  const snap = await db.collection("submissions").where("code", "==", code).get();
  const same = snap.docs.map(d => d.data()).filter(x => termKey(x.term) === termKey(term));
  const ref = db.doc("delivered/" + delKey(code, term));
  if (!same.length) { await ref.delete(); return; }
  const live = same.filter(x => x.env !== "dev").length;
  await ref.set(delDoc({ code, term, live, dev: same.length - live, at: Math.max(0, ...same.map(msOf)) }));
}

exports.trackDelivered = onDocumentWritten({ document: "submissions/{id}", region: REGION }, async event => {
  const b = event.data.before.exists ? event.data.before.data() : null;
  const a = event.data.after.exists ? event.data.after.data() : null;
  const todo = new Map();
  [b, a].forEach(d => { if (d && d.code) todo.set(delKey(d.code, d.term), d); });
  for (const d of todo.values()) await refreshDelivered(d.code, d.term);
});

// admin only: build the whole list again from every delivery (first time, or to repair it)
exports.rebuildDelivered = onCall({ region: REGION }, async req => {
  if (!req.auth || req.auth.token.email !== ADMIN_EMAIL) throw new HttpsError("permission-denied", "admin only");
  const db = admin.firestore();
  const groups = new Map();
  (await db.collection("submissions").get()).docs.forEach(s => {
    const x = s.data(); if (!x.code) return;
    const k = delKey(x.code, x.term);
    const g = groups.get(k) || { code: x.code, term: x.term, live: 0, dev: 0, at: 0 };
    if (x.env === "dev") g.dev++; else g.live++;
    g.at = Math.max(g.at, msOf(x));
    groups.set(k, g);
  });
  const w = db.bulkWriter();
  (await db.collection("delivered").get()).docs.forEach(d => { if (!groups.has(d.id)) w.delete(d.ref); });
  groups.forEach((g, k) => w.set(db.doc("delivered/" + k), delDoc(g)));
  await w.close();
  return { count: groups.size };
});
