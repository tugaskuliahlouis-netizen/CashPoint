const CACHE_NAME = "cashpoint-v5";
const BASE_URL = self.registration.scope;

const urlsToCache = [
  `${BASE_URL}`,
  `${BASE_URL}index.html`,
  `${BASE_URL}offline.html`,
  `${BASE_URL}manifest.json`,
  `${BASE_URL}icons/icon-72.png`,
  `${BASE_URL}icons/icon-96.png`,
  `${BASE_URL}icons/icon-128.png`,
  `${BASE_URL}icons/icon-144.png`,
  `${BASE_URL}icons/icon-152.png`,
  `${BASE_URL}icons/icon-192.png`,
  `${BASE_URL}icons/icon-384.png`,
  `${BASE_URL}icons/icon-512.png`,
  `${BASE_URL}icons/icon-192-maskable.png`,
  `${BASE_URL}icons/icon-512-maskable.png`,
  `${BASE_URL}widgets/dashboard.html`,
  `${BASE_URL}widgets/dashboard.json`,
  `${BASE_URL}icons/screenshot1.png`,
  `${BASE_URL}icons/screenshot2.png`,
];

// ── INSTALL ──────────────────────────────────────────────────
self.addEventListener("install", event => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(urlsToCache))
      .catch(err => console.error("Cache gagal:", err))
  );
});

// ── ACTIVATE ─────────────────────────────────────────────────
self.addEventListener("activate", event => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys.map(key => key !== CACHE_NAME && caches.delete(key))
      );
      await self.clients.claim();
    })()
  );
});

// ── FETCH ─────────────────────────────────────────────────────
self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);

  if (url.protocol.startsWith("chrome-extension")) return;
  if (request.method !== "GET") return;
  if (url.hostname === "api.anthropic.com") return;

  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.match(request).then(response =>
        response || fetch(request).catch(() => caches.match(`${BASE_URL}offline.html`))
      )
    );
  } else {
    event.respondWith(
      fetch(request)
        .then(networkResponse => {
          const clone = networkResponse.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(request, clone));
          return networkResponse;
        })
        .catch(() => caches.match(request))
    );
  }
});

// ── PERIODIC BACKGROUND SYNC ──────────────────────────────────
self.addEventListener("periodicsync", event => {
  if (event.tag === "cashpoint-sync") {
    event.waitUntil(
      (async () => {
        const clients = await self.clients.matchAll();
        clients.forEach(client =>
          client.postMessage({ type: "BACKGROUND_SYNC", tag: "cashpoint-sync" })
        );
      })()
    );
  }
});

// ── BACKGROUND SYNC ───────────────────────────────────────────
self.addEventListener("sync", event => {
  if (event.tag === "cashpoint-data-sync") {
    event.waitUntil(
      (async () => {
        const clients = await self.clients.matchAll();
        clients.forEach(client =>
          client.postMessage({ type: "SYNC_COMPLETE", tag: event.tag })
        );
      })()
    );
  }
});

// ── PUSH NOTIFICATIONS ────────────────────────────────────────
self.addEventListener("push", event => {
  let data = { title: "CashPoint", body: "Ada update untuk tokomu!", icon: "icons/icon-192.png" };
  try { if (event.data) data = { ...data, ...event.data.json() }; } catch {}

  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      icon: data.icon || "icons/icon-192.png",
      badge: "icons/icon-192.png",
      vibrate: [200, 100, 200],
      data: { url: BASE_URL }
    })
  );
});

self.addEventListener("notificationclick", event => {
  event.notification.close();
  event.waitUntil(
    clients.openWindow(event.notification.data?.url || BASE_URL)
  );
});

// ── MESSAGE HANDLER ───────────────────────────────────────────
self.addEventListener("message", event => {
  if (event.data?.type === "SKIP_WAITING") self.skipWaiting();
  if (event.data?.type === "REGISTER_PERIODIC_SYNC") {
    self.registration.periodicSync?.register("cashpoint-sync", {
      minInterval: 24 * 60 * 60 * 1000
    }).catch(() => {});
  }
});
