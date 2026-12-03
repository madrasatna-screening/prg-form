/* One navigation bar, the same on every page:
   متابعة الحلقات · التصوير · المونتاج (التسليمات · الاستمارة) · الرقابة · الإعدادات
   It shows for the admin (everything) and for the senior roles (only their departments);
   everyone else never sees it. */
import "./datefmt.js";   // every date box shows day/month/year
import { initializeApp, getApps, getApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAuth, onAuthStateChanged, signOut, EmailAuthProvider, reauthenticateWithCredential, updatePassword } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { getFirestore, doc, getDoc, updateDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

// the phone app (Operation): its background worker shows the push notifications.
// Live site only: the test site shares the same address, and two workers would mean two notifications.
if ("serviceWorker" in navigator && !location.pathname.includes("prg-form-dev")) {
  navigator.serviceWorker.register("sw.js").catch(e => console.warn("sw:", e));
}

const ADMIN = "admin@prg.local";
const app = getApps().length ? getApp() : initializeApp({
  apiKey: "AIzaSyBR-MeJoQ1MAIATbB9rW5ut14VXjixpM_c",
  authDomain: "prg-screening.firebaseapp.com",
  projectId: "prg-screening",
  storageBucket: "prg-screening.firebasestorage.app",
  messagingSenderId: "927135609781",
  appId: "1:927135609781:web:c35a1027e813c8734f5ffc"
});

/* full addresses: the shooting log is already on the live site, the other admin pages are still on the test site,
   so the same bar works on both and always leads back */
const SITE = "https://madrasatna-screening.github.io/";
// the bar is grouped by department; a department with more than one page gets a second row of tabs under the bar.
// each page lists who sees it: A = admin, SP = Senior Producer, SS = Senior Screener
const A = "admin", SP = "sproducer", SS = "sscreener";
const GROUPS = [
  ["📊 متابعة الحلقات", [[SITE + "prg-form/dashboard.html", "حالة الحلقات", [A, SP]]]],
  ["🎬 التصوير", [[SITE + "prg-form/shoot.html", "سجل التصوير", [A, SP]]]],
  ["🎞️ المونتاج", [[SITE + "prg-form/admin.html", "📋 التسليمات", [A, SP]], [SITE + "prg-form/index.html", "📝 الاستمارة", [A]]]],
  ["👁️ الرقابة", [[SITE + "prg-form/dashboard.html?p=review", "تقرير المشاهدة", [A, SP, SS]]]],
  ["⚙️ الإعدادات", [[SITE + "prg-form/admin.html?p=manage", "المستخدمين والقوائم", [A]]]]
];
const NAV_ROLES = [A, SP, SS];
const norm = p => p.replace(/\/$/, "/index.html").toLowerCase();
// a page is its path plus "?p=…" (admin.html and admin.html?p=manage are two pages)
const pageKey = u => { const x = new URL(u, location.href), p = x.searchParams.get("p"); return norm(x.pathname) + (p ? "?p=" + p : ""); };
const here = pageKey(location.href);

const css = document.createElement("style");
css.textContent =
  ".anav{display:flex;flex-wrap:wrap;gap:6px;align-items:center;padding:6px 16px;background:#0f1720;direction:rtl;" +
  "font-family:'Segoe UI',Tahoma,Arial,sans-serif}" +
  ".anav span{color:#9fb0c3;font-size:12px;margin-left:6px}" +
  ".anav a{color:#dbe4ee;text-decoration:none;font-size:13.5px;padding:7px 12px;border-radius:6px;min-height:34px;" +
  "display:inline-flex;align-items:center}" +
  ".anav a:hover{background:#243140}" +
  ".anav a.on{background:#1f5fbf;color:#fff;font-weight:600}" +
  ".anav[hidden]{display:none!important}" +
  ".asub{display:flex;gap:6px;padding:6px 16px;background:#e8edf3;border-bottom:1px solid #cfd8e3;direction:rtl;font-family:'Segoe UI',Tahoma,Arial,sans-serif}" +
  ".asub a{color:#1d2733;text-decoration:none;font-size:13.5px;padding:6px 14px;border-radius:6px;font-weight:600}" +
  ".asub a:hover{background:#d5dee9}" +
  ".asub a.on{background:#fff;color:#1f5fbf;box-shadow:0 1px 3px rgba(0,0,0,.12)}" +
  ".asub[hidden]{display:none!important}" +
  ".anav .me{margin-right:auto;position:relative}" +
  ".anav button{background:#3a4756;color:#fff;border:0;border-radius:6px;padding:7px 12px;font-size:13px;min-height:34px;cursor:pointer;font-family:inherit}" +
  ".anav button:hover{background:#4b5a6b}" +
  ".anav .menu{position:absolute;top:calc(100% + 4px);left:0;min-width:170px;background:#1d2733;border:1px solid #3a4756;" +
  "border-radius:8px;box-shadow:0 6px 18px rgba(0,0,0,.35);padding:4px;z-index:9800}" +
  ".anav .menu[hidden]{display:none}" +
  ".anav .menu button{display:block;width:100%;text-align:right;background:transparent}" +
  ".anav .menu button:hover{background:#243140}" +
  ".anpw{position:fixed;inset:0;z-index:10000;background:rgba(20,28,38,.85);display:flex;align-items:center;justify-content:center;" +
  "direction:rtl;font-family:'Segoe UI',Tahoma,Arial,sans-serif}" +
  ".anpw[hidden]{display:none}" +
  ".anpw form{background:#fff;border-radius:12px;padding:24px;width:min(380px,92vw);box-shadow:0 4px 20px rgba(0,0,0,.25)}" +
  ".anpw h3{margin:0 0 12px;text-align:center;font-size:18px}" +
  ".anpw input{width:100%;margin-bottom:10px;padding:10px;font-size:15px;border:1px solid #9aa4b0;border-radius:6px;box-sizing:border-box}" +
  ".anpw button{width:100%;padding:10px;font-size:15px;border:0;border-radius:6px;background:#1f5fbf;color:#fff;cursor:pointer;font-family:inherit}" +
  ".anpw button.sec{background:#e3e6ea;color:#111;margin-top:8px}" +
  ".anpw .m{color:#b00020;font-size:13px;min-height:18px;margin-bottom:8px;text-align:center}" +
  ".anpw .m.ok{color:#116611}" +
  /* while the admin is signed in, the bar is the only place for the user name and logout:
     hide each page's own copies so they don't repeat */
  "body.has-nav #out,body.has-nav #pwBtn,body.has-nav #who," +
  "body.has-nav .toolbar a[href='admin.html'],body.has-nav .toolbar>span:has(>button[dir=ltr]){display:none!important}" +
  /* the bar already says which page is open: drop the big page titles (and the admin page's empty title strip) */
  "body.has-nav #app>header,body.has-nav #app>.toolbar>h1{display:none!important}" +
  "@media print{.anav,.asub{display:none!important}}";
document.head.appendChild(css);

const nav = document.createElement("nav");
nav.className = "anav"; nav.hidden = true; nav.setAttribute("aria-label", "صفحات الأدمن");
nav.innerHTML = '<span id="anavLinks" style="display:contents;margin:0"></span>' +
  '<span class="me"><button type="button" id="anavMe" dir="ltr">👤 ▾</button>' +
  '<span class="menu" id="anavMenu" hidden><button type="button" id="anavPw">🔑 تغيير الباسورد</button>' +
  '<button type="button" id="anavOut">تسجيل خروج</button></span></span>';
// right under the orange "test version" strip when there is one, otherwise at the very top
const strip = [...document.body.children].find(el => /b45309/i.test(el.getAttribute("style") || "") || el.classList.contains("devbar"));
if (strip) strip.after(nav); else document.body.prepend(nav);
// second row: the pages inside the open department (only when this user sees more than one of them)
const sub = document.createElement("nav");
sub.className = "asub"; sub.hidden = true; sub.setAttribute("aria-label", "صفحات القسم");
nav.after(sub);
let subOn = false;
// draw the bar for one role: only the departments and pages that role may open
function drawFor(role) {
  const groups = GROUPS.map(([t, tabs]) => [t, tabs.filter(x => x[2].includes(role))]).filter(g => g[1].length);
  const cur = groups.find(([, tabs]) => tabs.some(([f]) => pageKey(f) === here));
  nav.querySelector("#anavLinks").innerHTML = groups.map(g => `<a href="${g[1][0][0]}"${g === cur ? ' class="on" aria-current="page"' : ""}>${g[0]}</a>`).join("");
  subOn = !!(cur && cur[1].length > 1);
  sub.innerHTML = subOn ? cur[1].map(([f, t]) => `<a href="${f}"${pageKey(f) === here ? ' class="on" aria-current="page"' : ""}>${t}</a>`).join("") : "";
}

const auth = getAuth(app), db = getFirestore(app);
// use the page's own logout when it has one (the shooting log warns about unsaved changes first)
const menu = nav.querySelector("#anavMenu");
nav.querySelector("#anavMe").onclick = e => { e.stopPropagation(); menu.hidden = !menu.hidden; };
document.addEventListener("click", () => { menu.hidden = true; });
nav.querySelector("#anavOut").onclick = () => { menu.hidden = true; const o = document.getElementById("out"); if (o) o.click(); else signOut(auth); };

// change-password box, the same on every page
const pw = document.createElement("div");
pw.className = "anpw"; pw.hidden = true;
pw.innerHTML = '<form><h3>تغيير الباسورد</h3>' +
  '<input type="password" name="o" placeholder="الباسورد الحالي" autocomplete="current-password" dir="ltr">' +
  '<input type="password" name="n" placeholder="الباسورد الجديد (6 حروف على الأقل)" autocomplete="new-password" dir="ltr">' +
  '<input type="password" name="n2" placeholder="اكتب الباسورد الجديد تاني" autocomplete="new-password" dir="ltr">' +
  '<div class="m"></div><button type="submit">حفظ الباسورد الجديد</button>' +
  '<button type="button" class="sec">إلغاء</button></form>';
document.body.appendChild(pw);
const pf = pw.querySelector("form"), pm = pw.querySelector(".m");
nav.querySelector("#anavPw").onclick = () => { menu.hidden = true; pf.reset(); pm.textContent = ""; pm.className = "m"; pw.hidden = false; pf.o.focus(); };
pw.querySelector(".sec").onclick = () => { pw.hidden = true; };
pf.addEventListener("submit", async e => {
  e.preventDefault();
  const u = auth.currentUser, o = pf.o.value, n = pf.n.value;
  pm.className = "m";
  if (!o || !n) { pm.textContent = "اكتب الباسورد الحالي والجديد"; return; }
  if (n.length < 6) { pm.textContent = "الباسورد الجديد لازم يكون 6 حروف على الأقل"; return; }
  if (n !== pf.n2.value) { pm.textContent = "الباسوردين الجداد مش زي بعض"; return; }
  if (n === o) { pm.textContent = "اختار باسورد مختلف عن الحالي"; return; }
  try {
    await reauthenticateWithCredential(u, EmailAuthProvider.credential(u.email, o));
    await updatePassword(u, n);
    if (mustChange) { await updateDoc(doc(db, "allowed", u.uid), { mustChange: false, pwChangedAt: serverTimestamp() }).catch(() => {}); mustChange = false; pw.querySelector(".sec").hidden = false; }
    pm.className = "m ok"; pm.textContent = "اتغيّر الباسورد ✔";
    setTimeout(() => { pw.hidden = true; }, 1200);
  } catch (err) {
    pm.textContent = err.code === "auth/network-request-failed" ? "مفيش اتصال بالنت"
      : (err.code === "auth/wrong-password" || err.code === "auth/invalid-credential") ? "الباسورد الحالي غلط"
      : "حصلت مشكلة، جرب تاني";
  }
});

let mustChange = false;
onAuthStateChanged(auth, async u => {
  let role = "", a = {};
  if (u && u.email === ADMIN) role = A;
  else if (u) { try { const s = await getDoc(doc(db, "allowed", u.uid)); a = s.exists() ? s.data() : {}; role = a.role || ""; } catch (e) { role = ""; } }
  if (auth.currentUser !== u) return;            // signed out / switched while we were reading the role
  const on = NAV_ROLES.includes(role);
  if (on) drawFor(role);
  nav.hidden = !on;
  sub.hidden = !(on && subOn);
  if (!on) { menu.hidden = true; pw.hidden = true; }
  nav.querySelector("#anavMe").textContent = "👤 " + (u ? u.email.split("@")[0] : "") + " ▾";
  document.body.classList.toggle("has-nav", on);
  document.body.classList.toggle("is-admin", role === A);
  // a new senior account must change its temporary password first (the shooting log asks by itself)
  mustChange = on && role !== A && a.mustChange === true && !location.pathname.endsWith("/shoot.html");
  if (mustChange) { pf.reset(); pm.className = "m"; pm.textContent = "أول دخول: غيّر الباسورد المؤقت"; pw.querySelector(".sec").hidden = true; pw.hidden = false; }
});
