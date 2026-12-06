/* Phone notifications of the Operation app (its own group "push": deploying it never touches the other functions).
   Phones are saved by the site in pushTokens/{address} = { uid, name, at, ua }; each goes by its account's role:
     • new shooting day, or new episodes added to a saved day → Post Producers + admin + Senior Producer
                                             + Senior Post Producer (he hands the new episodes to the editors)
     • new delivery / delivered again      → Screeners + Senior Screener + admin + Senior Producer
     • review result (notes / approved)    → admin + Senior Producer + the Post Producer who delivered that episode
     • episodes handed to an editor («المونتيرين») → that editor only, one notification for the lot
   (Telegram keeps working on its own, as before.) */
const { onDocumentCreated, onDocumentUpdated, onDocumentWritten } = require("firebase-functions/v2/firestore");
const { initializeApp } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");
const { getMessaging } = require("firebase-admin/messaging");
const { getAuth } = require("firebase-admin/auth");
initializeApp();

const REGION = "europe-west1";                                   // same place as the database (and the other functions)
const SITE = "https://madrasatna-screening.github.io/prg-form/";
const ADMIN_EMAIL = "admin@prg.local";
const BOSSES = ["admin", "sproducer"];                           // the Senior Producer gets what the admin gets
const pad = n => String(n).padStart(2, "0");
const dmy = s => /^\d{4}-\d{2}-\d{2}$/.test(s || "") ? s.split("-").reverse().join("/") : "";
const eps = n => n === 1 ? "حلقة واحدة" : n === 2 ? "حلقتين" : n + " " + (n <= 10 ? "حلقات" : "حلقة");
// notification text, right-to-left: one fact per line, each line held right-to-left (RLM), and the
// English / number parts (Day01, dates, codes) kept in their own box so they don't jump around
const ltr = s => "\u2068" + s + "\u2069";
const rtlLines = lines => lines.filter(Boolean).map(l => "\u200F" + l + "\u200F").join("\n");

// the saved phones of the accounts whose role is in `roles` (an account with no role saved is a Post Producer)
async function phonesOf(roles) {
  const db = getFirestore(), role = new Map();
  (await db.collection("allowed").get()).docs.forEach(d => role.set(d.id, d.get("role") || "producer"));
  try { role.set((await getAuth().getUserByEmail(ADMIN_EMAIL)).uid, "admin"); } catch (e) { /* no admin account */ }
  return (await db.collection("pushTokens").get()).docs.filter(d => roles.includes(role.get(d.get("uid"))));
}

// the saved phones of one account
async function phonesOfUser(uid) {
  if (!uid) return [];
  return (await getFirestore().collection("pushTokens").where("uid", "==", uid).get()).docs;
}

// admin / Senior Producer accounts already got it with the bosses
async function isBoss(uid) {
  try { if ((await getAuth().getUser(uid)).email === ADMIN_EMAIL) return true; } catch (e) { return false; }
  const a = await getFirestore().collection("allowed").doc(uid).get();
  return a.exists && a.get("role") === "sproducer";
}

async function send(roles, title, body, page, tag, uid) {
  const phones = uid ? await phonesOfUser(uid) : await phonesOf(roles);
  for (let i = 0; i < phones.length; i += 500) {                 // 500 phones per send at most
    const part = phones.slice(i, i + 500);
    const res = await getMessaging().sendEachForMulticast({
      tokens: part.map(d => d.id),
      webpush: {
        notification: { title, body, icon: SITE + "icon-192.png", dir: "rtl", lang: "ar", tag },
        fcmOptions: { link: SITE + page },
      },
    });
    // phones that uninstalled the app or turned notifications off: forget them
    const failed = new Map();                                    // any other failure: how many phones, per cause
    await Promise.all(res.responses.map((r, k) => {
      const code = r.error && r.error.code;
      if (code === "messaging/registration-token-not-registered" || code === "messaging/invalid-registration-token") return part[k].ref.delete();
      if (r.error) failed.set(code || r.error.message, (failed.get(code || r.error.message) || 0) + 1);
      return null;
    }));
    // an Error (with its stack) reaches Error Reporting, which e-mails the admin the first time a cause shows up
    failed.forEach((n, why) => console.error(new Error("push failed (" + why + ") for " + n + " phone(s) · " + tag)));
    console.log(tag, uid ? "owner" : roles.join("+"), "sent", res.successCount, "of", part.length);
  }
}

/* ---------- a new shooting day ---------- */
exports.notifyShootDay = onDocumentCreated({ document: "shoots/{id}", region: REGION }, async event => {
  const day = event.data && event.data.data();
  if (!day) return;
  if ((day.log || []).length !== 1) return;   // a day that was only moved (new studio / day number) is not new
  const body = rtlLines([
    "استوديو " + day.studio + " · " + ltr("Day" + pad(day.day)),
    (dmy(day.date) ? "التاريخ: " + ltr(dmy(day.date)) + " · " : "") + eps((day.eps || []).length),
    day.createdBy ? "سجّله: " + day.createdBy : "",
  ]);
  const tag = "shoot-" + event.params.id;
  // the Post Producers land on their shooting days, the admin / Senior Producer on the shooting log
  await send(["producer"], "🎬 يوم تصوير جديد", body, "index.html?shoots=1", tag);
  await send(BOSSES, "🎬 يوم تصوير جديد", body, "shoot.html", tag);
  await send(["spostproducer"], "🎬 يوم تصوير جديد", body, "editors.html", tag);   // straight to handing them out
});

/* ---------- episodes added to a day that was already saved ---------- */
exports.notifyShootEpisodes = onDocumentUpdated({ document: "shoots/{id}", region: REGION }, async event => {
  const before = event.data.before.data() || {}, day = event.data.after.data() || {};
  const had = new Set((before.eps || []).map(e => e.code).filter(Boolean));
  const added = (day.eps || []).map(e => e.code).filter(c => c && !had.has(c));
  if (!added.length) return;                                     // nothing new (edits, removals, notes): no notification
  const body = rtlLines([
    "استوديو " + day.studio + " · " + ltr("Day" + pad(day.day)) + (dmy(day.date) ? " · " + ltr(dmy(day.date)) : ""),
    "إجمالي اليوم: " + eps((day.eps || []).length),
    day.lastBy ? "عدّله: " + day.lastBy : "",
  ]);
  const title = "➕ حلقات جديدة في يوم تصوير";
  const tag = "shootadd-" + event.params.id + "-" + event.id;   // its own notification (doesn't replace an earlier one)
  await send(["producer"], title, body, "index.html?shoots=1", tag);
  await send(BOSSES, title, body, "shoot.html", tag);
  await send(["spostproducer"], title, body, "editors.html", tag);
});

/* ---------- deliveries and review results ---------- */
exports.notifySubmission = onDocumentWritten({ document: "submissions/{id}", region: REGION }, async event => {
  const before = event.data.before.exists ? event.data.before.data() : null;
  const after = event.data.after.exists ? event.data.after.data() : null;
  if (!after || after.env === "dev") return;                     // deleted, or saved from the test site
  const st = after.status || "submitted";
  if (before && (before.status || "submitted") === st) return;   // nothing new for the phones
  const lines = [after.code ? ltr(after.code) : "", after.channel ? "القناة: " + after.channel : "", after.producer ? "المنتج: " + after.producer : ""];
  const tag = "sub-" + event.params.id;
  if (!before || st === "submitted" || st === "fixed") {
    const title = st === "fixed" ? "🔄 الحلقة اتعدّلت واتسلّمت تاني" : "📥 تسليم جديد";
    const body = rtlLines(lines);
    await send(["library", "sscreener"], title, body, "index.html", tag);
    await send(BOSSES, title, body, "admin.html", tag);
  } else if (st === "changes" || st === "approved") {
    const title = st === "approved" ? "✅ صالحة للإذاعة" : "📝 فيه ملاحظات على الحلقة";
    const body = rtlLines([...lines, after.lastReviewerName ? "المشاهد: " + after.lastReviewerName : ""]);
    await send(BOSSES, title, body, "dashboard.html?p=review", tag);
    // and the Post Producer who delivered it (only his own episode; skipped if he is the admin / Senior Producer anyway)
    if (after.uid && !(await isBoss(after.uid))) {
      const mine = st === "approved" ? "✅ حلقتك صالحة للإذاعة" : "📝 حلقتك فيها ملاحظات";
      await send([], mine, body, "index.html", tag, after.uid);
    }
  }
});

/* ---------- episodes handed to an editor (the page «المونتيرين») ----------
   Each time episodes are handed out, the page writes one editsNotify/{id} per editor:
   { editorUid, editorName, n, codes, by, byUid, at, env }. The editor gets one notification for the lot
   (the day and how many), and the note is removed. Handed out from the test site: no notification. */
const cairoDay = d => new Intl.DateTimeFormat("ar-EG-u-nu-latn", { timeZone: "Africa/Cairo", weekday: "long" }).format(d);
const cairoYmd = d => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
exports.notifyEditsAssigned = onDocumentCreated({ document: "editsNotify/{id}", region: REGION }, async event => {
  const x = event.data && event.data.data();
  if (!x || !x.editorUid) return;
  if (x.env !== "dev") {
    const codes = Array.isArray(x.codes) ? x.codes.filter(Boolean) : [];
    const n = Number(x.n) || codes.length || 1;
    const at = x.at && x.at.toDate ? x.at.toDate() : new Date();
    const body = rtlLines([
      "يوم " + cairoDay(at) + " " + ltr(dmy(cairoYmd(at))) + " · " + eps(n),
      codes.length ? codes.slice(0, 3).map(ltr).join("، ") + (codes.length > 3 ? " …" : "") : "",
      x.by ? "وزّعها: " + x.by : "",
    ]);
    await send([], "🎞️ اتوزّع عليك حلقات جديدة", body, "editors.html", "edits-" + event.params.id, x.editorUid);
  }
  await event.data.ref.delete().catch(e => console.warn("editsNotify delete", e.message));
});
