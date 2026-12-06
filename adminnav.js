/* One navigation bar, the same on every page:
   متابعة الحلقات · التصوير · المونتاج (التسليمات · المونتيرين) · الرقابة · الإعدادات
   It shows for the admin (everything) and for the senior roles (only their departments);
   everyone else never sees it. */
import "./datefmt.js";   // every date box shows day/month/year
import { initializeApp, getApps, getApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAuth, onAuthStateChanged, signOut, EmailAuthProvider, reauthenticateWithCredential, updatePassword } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { getFirestore, initializeFirestore, persistentLocalCache, persistentMultipleTabManager, doc, getDoc, setDoc, updateDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

// the phone app (Operation): its background worker (sw.js) shows the push notifications and keeps a copy of the
// app's files on the device, so pages open at once. Live site only: the test site shares the same address,
// and two workers would mean two notifications.
if ("serviceWorker" in navigator && !location.pathname.includes("prg-form-dev")) {
  navigator.serviceWorker.register("sw.js").catch(e => console.warn("sw:", e));
  // the page opened from that copy: when the worker says a newer version has just arrived, reload once to show it,
  // but only right at the start (first 8 seconds, nothing typed or tapped yet), so no one's work is ever cut
  const t0 = Date.now(), opStart = location.href; let touched = false;
  for (const ev of ["pointerdown", "keydown", "input"]) addEventListener(ev, () => { touched = true; }, true);
  navigator.serviceWorker.addEventListener("message", e => {
    const d = e.data || {};
    if (d.type !== "op-newer" || touched || Date.now() - t0 > 8000 || window.top !== window) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || "")) return;   // already typing in a box
    if (d.path !== location.pathname && !/\.js$/.test(d.path)) return;   // another page changed: it shows when it is opened
    const k = "op_reload_" + d.path, last = +sessionStorage.getItem(k) || 0;
    if (Date.now() - last < 60000) return;                               // at most once a minute per file: never a loop
    sessionStorage.setItem(k, String(Date.now()));
    if (location.href === opStart) location.reload(); else location.replace(opStart);   // the address it opened with (?shoots=1, ?code=…)
  });
  navigator.serviceWorker.startMessages();
  navigator.serviceWorker.controller?.postMessage({ type: "op-ask" });   // did one arrive while this page was starting?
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
// each page lists who sees it: A = admin, SP = Senior Producer, SS = Senior Screener,
// SPP = Senior Post Producer (hands the episodes to the editors), ED = Editor (المونتير)
const A = "admin", SP = "sproducer", SS = "sscreener", SPP = "spostproducer", ED = "editor";
// «الرقابة» has no emoji of its own, so it is drawn here in the same style: a page with a crossed-out eye
const CENSOR_ICON = '<svg class="aico" viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="aico-pg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#dfe6ee"/></linearGradient><linearGradient id="aico-hb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6fb1ff"/><stop offset="1" stop-color="#2b6de0"/></linearGradient><linearGradient id="aico-ln" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b3bfcd"/><stop offset="1" stop-color="#8a98a9"/></linearGradient><linearGradient id="aico-bl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#cfe3ff"/><stop offset="1" stop-color="#9fc4f7"/></linearGradient><radialGradient id="aico-rd" cx="0.38" cy="0.3" r="0.8"><stop offset="0" stop-color="#ff8a80"/><stop offset="0.55" stop-color="#ef3b3b"/><stop offset="1" stop-color="#b81e2b"/></radialGradient><mask id="aico-cut"><rect width="64" height="64" fill="#fff"/><circle cx="45" cy="45" r="19" fill="#000"/></mask></defs><g mask="url(#aico-cut)"><rect x="4" y="7.5" width="48" height="44" rx="8" fill="#5b6b7d" opacity=".35" transform="translate(0 1.6)"/><rect x="4" y="7.5" width="48" height="44" rx="8" fill="url(#aico-pg)" stroke="#aab6c4" stroke-width="1.2"/><path d="M12 7.5h32a8 8 0 0 1 8 8v4.5H4v-4.5a8 8 0 0 1 8-8z" fill="url(#aico-hb)"/><circle cx="12" cy="13.8" r="2.4" fill="#ff5f57"/><circle cx="19" cy="13.8" r="2.4" fill="#febc2e"/><circle cx="26" cy="13.8" r="2.4" fill="#28c840"/><rect x="10" y="26" width="22" height="4.2" rx="2.1" fill="url(#aico-ln)"/><rect x="10" y="33.5" width="22" height="4.2" rx="2.1" fill="url(#aico-ln)"/><rect x="10" y="41" width="16" height="4.2" rx="2.1" fill="url(#aico-ln)"/><rect x="36" y="26" width="10" height="16" rx="2.5" fill="url(#aico-bl)"/></g><circle cx="45" cy="46.6" r="16" fill="#5b1218" opacity=".3"/><circle cx="45" cy="45" r="16" fill="url(#aico-rd)" stroke="#fff" stroke-width="2.6"/><ellipse cx="41" cy="38.5" rx="7" ry="3.2" fill="#fff" opacity=".28"/><path d="M34 45.5c3-4.6 6.7-6.9 11-6.9s8 2.3 11 6.9c-3 4.6-6.7 6.9-11 6.9s-8-2.3-11-6.9z" fill="#fff"/><circle cx="45" cy="45.5" r="4" fill="#2b2f36"/><circle cx="46.4" cy="44.2" r="1.2" fill="#fff"/><path d="M35.5 55l19-19" stroke="#c4202d" stroke-width="6" stroke-linecap="round"/><path d="M35.5 55l19-19" stroke="#fff" stroke-width="3" stroke-linecap="round"/></svg>';
// «الخريطة» (the channel's TV grid) is drawn the same way: a TV whose screen is a grid in the map's colours
const GRID_ICON = '<svg class="aico" viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="agi-tvb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6f8196"/><stop offset="1" stop-color="#3a4756"/></linearGradient><linearGradient id="agi-tvs" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#26313d"/><stop offset="1" stop-color="#121a22"/></linearGradient><radialGradient id="agi-tva" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#ff8a80"/><stop offset="1" stop-color="#c62828"/></radialGradient></defs><path d="M32 15 L21 4 M32 15 L43 4" stroke="#5b6b7d" stroke-width="2.6" stroke-linecap="round"/><circle cx="21" cy="4" r="2.6" fill="url(#agi-tva)"/><circle cx="43" cy="4" r="2.6" fill="url(#agi-tva)"/><path d="M16 55 l-3 6 M48 55 l3 6" stroke="#3a4756" stroke-width="3.4" stroke-linecap="round"/><rect x="3" y="15.6" width="58" height="41" rx="9" fill="#1d2733" opacity=".3"/><rect x="3" y="14" width="58" height="41" rx="9" fill="url(#agi-tvb)" stroke="#2f3b4a" stroke-width="1.2"/><rect x="7.5" y="18.5" width="49" height="32" rx="5" fill="url(#agi-tvs)"/><g stroke="#0d141b" stroke-width=".6"><rect x="10.5" y="21.5" width="13.3" height="7.8" rx="1.6" fill="#9DD161"/><rect x="25.35" y="21.5" width="13.3" height="7.8" rx="1.6" fill="#FFFF54"/><rect x="40.2" y="21.5" width="13.3" height="7.8" rx="1.6" fill="#ffffff"/><rect x="10.5" y="30.6" width="13.3" height="7.8" rx="1.6" fill="#68349A"/><rect x="25.35" y="30.6" width="13.3" height="7.8" rx="1.6" fill="#A6A6A6"/><rect x="40.2" y="30.6" width="13.3" height="7.8" rx="1.6" fill="#9DD161"/><rect x="10.5" y="39.7" width="13.3" height="7.8" rx="1.6" fill="#EA3323"/><rect x="25.35" y="39.7" width="13.3" height="7.8" rx="1.6" fill="#ffffff"/><rect x="40.2" y="39.7" width="13.3" height="7.8" rx="1.6" fill="#FFFF54"/></g><path d="M10 20.5 h20 l-8 7 h-12 z" fill="#fff" opacity=".1"/></svg>';
// «المونتيرين»: a montage timeline (clips on tracks, the red playhead), drawn like the map's icon
const EDIT_ICON = '<svg class="aico" viewBox="0 0 64 64" aria-hidden="true"><rect x="3" y="11.6" width="58" height="44" rx="8" fill="#1d2733" opacity=".3"/><rect x="3" y="10" width="58" height="44" rx="8" fill="#4a5a6c" stroke="#2f3b4a" stroke-width="1.2"/><rect x="7" y="14" width="50" height="36" rx="4.5" fill="#17202a"/><path d="M12 17.5v2.2M18 17.5v1.4M24 17.5v2.2M30 17.5v1.4M42 17.5v2.2M48 17.5v1.4M54 17.5v2.2" stroke="#7d8ea2" stroke-width="1.2" stroke-linecap="round"/><rect x="10" y="22.5" width="17" height="8.5" rx="2" fill="#4f8fe8"/><rect x="28.6" y="22.5" width="11.4" height="8.5" rx="2" fill="#a06fdc"/><rect x="41.6" y="22.5" width="12.4" height="8.5" rx="2" fill="#35b5aa"/><rect x="14" y="33" width="21" height="7.5" rx="2" fill="#f3a93b"/><rect x="38" y="33" width="11" height="7.5" rx="2" fill="#e8665b"/><rect x="10" y="42.5" width="44" height="5" rx="1.8" fill="#5cbf60"/><path d="M13 45v0M15.5 43.8v2.4M18 44.3v1.4M20.5 43.4v3.2M23 44v2M25.5 43.6v2.8M28 44.4v1.2M30.5 43.5v3M33 44.1v1.8M38.5 43.7v2.6M41 44.3v1.4M43.5 43.4v3.2M46 44v2M48.5 43.7v2.6M51 44.3v1.4" stroke="#1f5d27" stroke-width="1.1" stroke-linecap="round"/><path d="M36 16.5v33.5" stroke="#ff3b30" stroke-width="1.9" stroke-linecap="round"/><path d="M32 11.8h8l-4 5.2z" fill="#ff3b30" stroke="#b81e2b" stroke-width=".6" stroke-linejoin="round"/></svg>';

const GROUPS = [
  ["📊 متابعة الحلقات", [[SITE + "prg-form/dashboard.html", "حالة الحلقات", [A, SP, SPP]], [SITE + "prg-form/grid.html", GRID_ICON + "الخريطة", [A, SP, SPP]]]],
  ["🎬 التصوير", [[SITE + "prg-form/shoot.html", "سجل التصوير", [A, SP]]]],
  ["🎞️ المونتاج", [[SITE + "prg-form/admin.html", "📋 التسليمات", [A, SP, SPP]], [SITE + "prg-form/editors.html", EDIT_ICON + "المونتيرين", [A, SP, SPP, ED]], [SITE + "prg-form/index.html", "📝 الاستمارة", [SPP]]]],
  [CENSOR_ICON + "الرقابة", [[SITE + "prg-form/dashboard.html?p=review", "تقرير المشاهدة", [A, SP, SS]]]],
  ["⚙️ الإعدادات", [[SITE + "prg-form/admin.html?p=manage", "المستخدمين والقوائم", [A]]]]
];
const NAV_ROLES = [A, SP, SS, SPP, ED];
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
  ".anav .aico,.asub .aico{width:1.3em;height:1.3em;flex:0 0 auto;margin-inline-end:.28em;vertical-align:-.25em}" +   // same size as the emoji beside it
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
  /* phones: the tabs sit in a fixed grid of 3 equal boxes, so the bar looks the same on every page
     (in a free row, the open tab's bold title made the tabs wrap differently from page to page) */
  "@media screen and (max-width:600px){" +
  ".anav:has(#anavLinks>a:nth-child(3)){display:grid;grid-template-columns:repeat(3,minmax(0,1fr));align-items:stretch;padding:6px 8px}" +
  ".anav:has(#anavLinks>a:nth-child(3)) a{justify-content:center;white-space:nowrap;overflow:hidden;padding:7px 4px}" +
  ".anav:has(#anavLinks>a:nth-child(3)) .me{margin:0;grid-column:-2}" +
  ".anav:has(#anavLinks>a:nth-child(3)) #anavMe{width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}}" +
  "@media screen and (max-width:360px){.anav a{font-size:12.5px;white-space:normal!important;text-align:center;line-height:1.25}}" +
  /* computers and tablets: the bar and its second row stay at the top while the page scrolls, and each page's own button strip
     sticks right under them. Not on phones (narrow, or turned sideways): there the bar scrolls away to leave room for the page */
  "@media screen and (min-width:601px) and (min-height:501px){" +
  ".ahead{position:sticky;top:0;z-index:50}" +
  "body.has-nav .toolbar{top:var(--anav-h,0px)}" +
  "html{scroll-padding-top:var(--anav-h,0px)}}" +     // a part the page scrolls to is not hidden under the bar
  "@media print{.anav,.asub{display:none!important}}";
document.head.appendChild(css);

const nav = document.createElement("nav");
nav.className = "anav"; nav.hidden = true; nav.setAttribute("aria-label", "صفحات الأدمن");
nav.innerHTML = '<span id="anavLinks" style="display:contents;margin:0"></span>' +
  '<span class="me"><button type="button" id="anavMe" dir="ltr">👤 ▾</button>' +
  '<span class="menu" id="anavMenu" hidden><button type="button" id="anavPw">🔑 تغيير الباسورد</button>' +
  '<button type="button" id="anavOut">تسجيل خروج</button></span></span>';
// right under the orange "test version" strip when there is one, otherwise at the very top,
// in one box with its second row (below), so the two stay at the top together while the page scrolls
const head = document.createElement("div");
head.className = "ahead"; head.append(nav);
const strip = [...document.body.children].find(el => /b45309/i.test(el.getAttribute("style") || "") || el.classList.contains("devbar"));
if (strip) strip.after(head); else document.body.prepend(head);
// second row: the pages inside the open department (only when this user sees more than one of them)
const sub = document.createElement("nav");
sub.className = "asub"; sub.hidden = true; sub.setAttribute("aria-label", "صفحات القسم");
nav.after(sub);
let subOn = false;
// the box's height (one or two rows, more on phones; 0 when hidden) tells the page's own strip where to stick
if ("ResizeObserver" in window) new ResizeObserver(() => document.documentElement.style.setProperty("--anav-h", head.offsetHeight + "px")).observe(head);
// draw the bar for one role: only the departments and pages that role may open
function drawFor(role) {
  const groups = GROUPS.map(([t, tabs]) => [t, tabs.filter(x => x[2].includes(role))]).filter(g => g[1].length);
  const cur = groups.find(([, tabs]) => tabs.some(([f]) => pageKey(f) === here));
  nav.querySelector("#anavLinks").innerHTML = groups.map(g => `<a href="${g[1][0][0]}"${g === cur ? ' class="on" aria-current="page"' : ""}>${g[0]}</a>`).join("");
  subOn = !!(cur && cur[1].length > 1);
  sub.innerHTML = subOn ? cur[1].map(([f, t]) => `<a href="${f}"${pageKey(f) === here ? ' class="on" aria-current="page"' : ""}>${t}</a>`).join("") : "";
}

// in the phone app, the pages with big tables (متابعة الحلقات · التسليمات · التصوير) keep their data on the device too:
// same rule as in those pages; whichever starts first sets it up (shoot.html runs this file first)
const dbFor = a => {
  if (window.top === window && /\/(dashboard|admin|shoot|grid)\.html$/.test(location.pathname)
      && (matchMedia("(display-mode: standalone)").matches || navigator.standalone === true)) {
    try { return initializeFirestore(a, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) }); } catch (e) {}
  }
  return getFirestore(a);
};
const auth = getAuth(app), db = dbFor(app);
// use the page's own logout when it has one (the shooting log warns about unsaved changes first)
const menu = nav.querySelector("#anavMenu");
nav.querySelector("#anavMe").onclick = e => { e.stopPropagation(); menu.hidden = !menu.hidden; };
document.addEventListener("click", () => { menu.hidden = true; });
nav.querySelector("#anavOut").onclick = () => {
  menu.hidden = true;
  // forget the role this phone remembered, so the app's next start does not jump to this account's page
  // (index.html saves it again at the next sign-in; the live and test sites share this storage and the sign-in)
  try { localStorage.removeItem("prg2_role"); localStorage.removeItem("prgdev_role"); } catch (e) {}
  const o = document.getElementById("out"); if (o) o.click(); else signOut(auth);
};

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
  // phone notifications: an account with no role saved is a Post Producer (same rule as the rest of the site)
  pushSetup(u, role === A ? A : (u ? (a.role || "producer") : ""), a.displayName).catch(e => console.warn("push:", e));
});

/* ---------- phone notifications (the Operation app): shooting days, deliveries and review results, by role ----------
   The bar at the bottom asks once; after «فعّل الإشعارات» this phone's notification address is saved in
   pushTokens/{address}, and the server (functions notifyShootDay, notifySubmission) sends to the phones of the right roles. */
// the project's PUBLIC Web Push key (Firebase → Project settings → Cloud Messaging → Web Push certificates)
const VAPID = "BDbcMZMW5VHZrtI--mDgqhKboMAwJ96TxIyYlFx4TR8hfwI3Jb9E7iEs8NRzh3T0y44Npoks3R4pgbGc23Xk-D8";
// who is asked to turn them on, and what each one gets (the functions notifyShootDay / notifySubmission send them)
const PUSH_ROLES = [A, SP, SS, "producer", "library", ED, SPP];
const PUSH_WHAT = { producer: "أول ما يوم تصوير جديد يتضاف، وأول ما نتيجة مشاهدة حلقتك تطلع", library: "أول ما حلقة تتسلّم", [SS]: "أول ما حلقة تتسلّم",
                    [A]: "بأيام التصوير والتسليمات ونتايج المشاهدة", [SP]: "بأيام التصوير والتسليمات ونتايج المشاهدة",
                    [ED]: "أول ما حلقات جديدة تتوزّع عليك", [SPP]: "أول ما يوم تصوير جديد يتضاف، وأول ما نتيجة مشاهدة حلقة من اللي سلّمتها تطلع" };
const PUSH_LIVE = !location.pathname.includes("prg-form-dev") && window.top === window;   // test site: never (it shares this address)
const IOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const STANDALONE = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
const pcss = document.createElement("style");
pcss.textContent = '.anpush{position:fixed;left:12px;right:12px;bottom:calc(12px + env(safe-area-inset-bottom));z-index:9990;max-width:640px;margin:0 auto;' +
  'background:#1d2733;color:#fff;border-radius:10px;padding:10px 12px;display:flex;gap:8px;align-items:center;flex-wrap:wrap;direction:rtl;' +
  'font:14px/1.5 "Segoe UI",Tahoma,Arial,sans-serif;box-shadow:0 6px 20px rgba(0,0,0,.3)}' +
  '.anpush[hidden]{display:none}.anpush span{flex:1 1 220px}' +
  '.anpush button{border:0;border-radius:6px;padding:8px 12px;font:inherit;cursor:pointer;color:#fff;background:#3a4756}.anpush .go{background:#1d7a3a}';
document.head.appendChild(pcss);
const pushBar = document.createElement("div");
pushBar.className = "anpush"; pushBar.hidden = true;
document.body.appendChild(pushBar);
const snooze = days => { try { localStorage.setItem("prg2_push_later", String(Date.now() + days * 864e5)); } catch (e) {} };
const snoozed = () => { try { return Date.now() < +(localStorage.getItem("prg2_push_later") || 0); } catch (e) { return false; } };

// this phone's notification address (null where the browser has no web push)
async function pushToken() {
  const { getMessaging, getToken, isSupported } = await import("https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging.js");
  if (!(await isSupported())) return null;
  const reg = await navigator.serviceWorker.register("sw.js");   // already registered: the same worker comes back
  await navigator.serviceWorker.ready;
  return getToken(getMessaging(app), { vapidKey: VAPID, serviceWorkerRegistration: reg });
}
async function pushSave(u, name) {
  const t = await pushToken();
  if (!t) return false;
  await setDoc(doc(db, "pushTokens", t), { uid: u.uid, name: String(name || u.email.split("@")[0]).trim().slice(0, 80),
                                           at: serverTimestamp(), ua: navigator.userAgent.slice(0, 300) });
  return true;
}
async function pushSetup(u, role, name) {
  pushBar.hidden = true;
  if (!u || !PUSH_LIVE || !PUSH_ROLES.includes(role)) return;
  if (!("serviceWorker" in navigator && "Notification" in window && "PushManager" in window)) {
    // iPhone / iPad: notifications work only from the app on the home screen
    if (IOS && !STANDALONE && !snoozed()) bar("📲 علشان توصلك الإشعارات: من Safari دوس زرار المشاركة ← «Add to Home Screen»، وبعد كده افتح من أيقونة Operation.");
    return;
  }
  if (Notification.permission === "granted") { await pushSave(u, name); return; }   // already on: keep this phone's address fresh, silently
  if (Notification.permission === "denied" || snoozed()) return;
  bar("🔔 فعّل الإشعارات علشان يوصلك إشعار " + PUSH_WHAT[role] + ".", "فعّل الإشعارات", async go => {
    const p = await Notification.requestPermission();      // first thing on the tap: iPhone asks only from a tap
    if (p !== "granted") { say("الإشعارات اتقفلت. تقدر تفتحها بعدين من إعدادات الموبايل للتطبيق ده."); go.remove(); return; }
    if (!(await pushSave(u, name))) throw new Error("المتصفح ده مش بيدعم الإشعارات");
    pushBar.innerHTML = "<span>✓ الإشعارات اتفعّلت على الجهاز ده.</span>";
    setTimeout(() => { pushBar.hidden = true; }, 2500);
  });
}
const say = t => { const s = pushBar.querySelector("span"); if (s) s.textContent = t; };
function bar(text, btn, act) {
  pushBar.innerHTML = "<span></span>" + (btn ? '<button type="button" class="go"></button>' : "") + '<button type="button" class="no">مش دلوقتي</button>';
  say(text);
  pushBar.hidden = false;
  pushBar.querySelector(".no").onclick = () => { snooze(7); pushBar.hidden = true; };   // asks again after a week
  const go = pushBar.querySelector(".go");
  if (!go) return;
  go.textContent = btn;
  go.onclick = async () => {
    go.disabled = true; go.textContent = "⏳ لحظة…";
    try { await act(go); }
    catch (e) { console.warn("push:", e); say("معرفتش أفعّل الإشعارات (" + (e.code || e.message) + "). جرّب تاني بعد شوية."); go.disabled = false; go.textContent = "جرّب تاني"; }
  };
}
