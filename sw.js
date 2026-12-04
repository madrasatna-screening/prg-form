/* The Operation app's background worker (live site only).
   1) Push notifications: shows them, and opens the right page when one is tapped.
   2) Faster start: keeps a copy of the app's own files (the pages, adminnav.js, datefmt.js) and of the
      Firebase libraries on the device. A page opens from the copy at once, and at the same moment a fresh
      copy is fetched from GitHub. If the fresh copy is different, it replaces the old one and the open
      page is told: the page reloads itself if it has only just opened (nothing typed or tapped yet);
      otherwise the new version shows from the next page or the next start.
      Sign-in and data (googleapis.com) always go straight to Firebase: this file never touches them.
   To throw all the copies away (e.g. if something ever goes wrong), raise FILES to op-files-2. */
importScripts("https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging-compat.js");

firebase.initializeApp({
  apiKey: "AIzaSyBR-MeJoQ1MAIATbB9rW5ut14VXjixpM_c",
  authDomain: "prg-screening.firebaseapp.com",
  projectId: "prg-screening",
  storageBucket: "prg-screening.firebasestorage.app",
  messagingSenderId: "927135609781",
  appId: "1:927135609781:web:c35a1027e813c8734f5ffc"
});
firebase.messaging();   // a push that carries a notification is shown by this on its own

const FILES = "op-files-1";
const LIB = "https://www.gstatic.com/firebasejs/10.14.1/";       // a fixed version: kept as it is
const HOME = new URL("./", self.registration.scope);              // …/prg-form/
const FIRST = ["index.html", "dashboard.html", "admin.html", "shoot.html", "adminnav.js", "datefmt.js"];
const newerAt = {};   // path → when a newer version arrived (a page that has just opened asks for these)

const usable = r => !!r && r.ok && !r.redirected && (r.type === "basic" || r.type === "cors" || r.type === "default");
const keyOf = u => u.origin + u.pathname;   // index.html?shoots=1 is the same file as index.html

self.addEventListener("install", e => {
  self.skipWaiting();
  // copy the app's files right away, so even the first start after this is fast
  e.waitUntil(caches.open(FILES).then(c => Promise.all(FIRST.map(f => {
    const u = new URL(f, HOME);
    return fetch(u.href, { cache: "no-cache" }).then(r => usable(r) ? c.put(keyOf(u), r) : 0).catch(() => {});
  }))));
});
self.addEventListener("activate", e => e.waitUntil(
  caches.keys()
    .then(ks => Promise.all(ks.filter(k => k.startsWith("op-files-") && k !== FILES).map(k => caches.delete(k))))
    .then(() => self.clients.claim())
));

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const u = new URL(req.url);
  if (u.href.startsWith(LIB)) { e.respondWith(keepLib(req)); return; }
  if (u.origin !== HOME.origin || !u.pathname.startsWith(HOME.pathname)) return;      // sign-in, data, other sites: untouched
  if (!/(\/|\.html|\.js)$/.test(u.pathname) || u.pathname.endsWith("/sw.js")) return;  // pictures, manifest: as before
  e.respondWith(fromCopy(e, req, u));
});

// Firebase libraries: the copy if there is one, otherwise fetch and keep
async function keepLib(req) {
  try {
    const c = await caches.open(FILES), hit = await c.match(req.url);
    if (hit) return hit;
    const r = await fetch(req);
    if (usable(r)) c.put(req.url, r.clone()).catch(() => {});
    return r;
  } catch (err) { return fetch(req); }   // the device's storage is full or blocked: just use the network, as before
}

// pages and the site's scripts: the copy at once, and a fresh copy fetched alongside
async function fromCopy(e, req, u) {
  const key = keyOf(u);
  let c, old;
  try { c = await caches.open(FILES); old = await c.match(key); }
  catch (err) { return fetch(req); }   // the device's storage is full or blocked: just use the network, as before
  const net = (req.mode === "navigate" ? fetch(u.href, { cache: "no-cache", credentials: "same-origin" }) : fetch(req, { cache: "no-cache" }))
    .then(async r => {
      if (usable(r)) {
        try {
          const prev = await c.match(key);
          await c.put(key, r.clone());
          if (prev && (await prev.text()) !== (await r.clone().text())) newer(u.pathname);
        } catch (err) {}
      }
      return r;
    });
  if (old) { e.waitUntil(net.catch(() => {})); return old; }
  try {
    const r = await net;
    return req.mode === "navigate" && !usable(r) ? fetch(req) : r;   // e.g. a redirect: let the browser follow it
  } catch (err) { return fetch(req); }
}

async function newer(path) {
  newerAt[path] = Date.now();
  for (const cl of await self.clients.matchAll({ type: "window" })) cl.postMessage({ type: "op-newer", path });
}
// a page that has just opened asks whether a newer version arrived while it was starting
self.addEventListener("message", e => {
  if (!e.data || e.data.type !== "op-ask" || !e.source) return;
  for (const [path, t] of Object.entries(newerAt)) if (Date.now() - t < 15000) e.source.postMessage({ type: "op-newer", path });
});
