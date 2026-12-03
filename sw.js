/* The Operation app's background worker.
   It only shows push notifications (and opens the right page when one is tapped).
   It does NOT keep copies of the pages, so every update on GitHub shows up straight away. */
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

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));
