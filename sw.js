/* ============================================================
   sw.js — Service Worker (অ্যাপ ইনস্টল ও অফলাইন ক্যাশের ফাইল)
   ------------------------------------------------------------
   ⚠️ index.html বা অন্য কোনো ফাইল আপডেট করলে নিচের CACHE_VERSION-এর
      সংখ্যাটা এক বাড়িয়ে দিন (v1 → v2 → v3 ...)। না বাড়ালে ফোনে
      পুরোনো ভার্সনই দেখাতে পারে।
   ============================================================ */
const CACHE_VERSION = "v3";
const CACHE_NAME = "school-app-" + CACHE_VERSION;

// অ্যাপের নিজের ফাইল — প্রথমবার খুললেই ক্যাশে রাখা হয়
const APP_SHELL = [
  "./",
  "./index.html",
  "./manifest.json",
  "./icon-192.png",
  "./icon-512.png",
  "./icon-maskable-512.png"
];

// এই সাইটগুলোর স্ক্রিপ্ট/ফন্ট/ছবি ক্যাশে রাখা হবে (অফলাইনে অ্যাপ খুলতে সাহায্য করে)
const CACHEABLE_HOSTS = [
  "www.gstatic.com",
  "cdn.jsdelivr.net",
  "cdnjs.cloudflare.com",
  "fonts.googleapis.com",
  "fonts.gstatic.com",
  "i.ibb.co"
];

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => Promise.all(APP_SHELL.map(url => cache.add(url).catch(() => {}))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith("school-app-") && k !== CACHE_NAME).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // Firestore, Firebase Auth, ImgBB API, EmailJS — এগুলো কখনো ক্যাশ হবে না (সবসময় সরাসরি নেটওয়ার্ক)
  const sameOrigin = url.origin === self.location.origin;
  if (!sameOrigin && !CACHEABLE_HOSTS.includes(url.hostname)) return;

  // পেজ নেভিগেশন: নেটওয়ার্ক আগে, না পেলে ক্যাশের index.html
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req).then(res => {
        const copy = res.clone();
        caches.open(CACHE_NAME).then(c => c.put("./index.html", copy));
        return res;
      }).catch(() => caches.match("./index.html").then(r => r || caches.match("./")))
    );
    return;
  }

  // বাকি সব: stale-while-revalidate (ক্যাশ থেকে সাথে সাথে দেখায়, পেছনে নতুন কপি এনে রাখে)
  event.respondWith(
    caches.open(CACHE_NAME).then(cache =>
      cache.match(req).then(cached => {
        const fetching = fetch(req).then(res => {
          if (res && (res.status === 200 || res.type === "opaque")) cache.put(req, res.clone());
          return res;
        }).catch(() => cached);
        return cached || fetching;
      })
    )
  );
});
