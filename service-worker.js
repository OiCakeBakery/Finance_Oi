const CACHE_VERSION = "finance-oi-v1.3.0";
const STATIC_CACHE = `static-${CACHE_VERSION}`;
const RUNTIME_CACHE = `runtime-${CACHE_VERSION}`;

// Daftarkan aset inti dan halaman PWA yang sudah diperbarui
const PRECACHE_URLS = [
  "./",
  "./index.html",
  "./home-Oi.html",
  "./login-Oi.html",
  "./dashboard-Oi.html",
  "./product-Oi.html",
  "./sales-Oi.html",
  "./report-Oi.html",
  "./brandlogo.html",
  "./manifest.json",
  "./offline.html",
  "./icons/icon-192.png",
  "./icons/icon-512.png"
];

// Install: pre-cache aset inti dengan bypass HTTP cache
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE).then(async (cache) => {
      for (const url of PRECACHE_URLS) {
        try {
          const req = new Request(url, { cache: "reload" });
          const res = await fetch(req);
          if (res && res.ok) {
            await cache.put(url, res);
          }
        } catch (err) {
          // Lewati jika file opsional belum tersedia di repo
        }
      }
    })
  );
  self.skipWaiting();
});

// Pesan kontrol opsional dari halaman (mis. skipWaiting)
self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

// Activate: hapus cache versi lama
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== STATIC_CACHE && key !== RUNTIME_CACHE)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

// Helper: cek apakah request mengarah ke Google Apps Script / JSONP
function isAppsScriptRequest(url) {
  return (
    url.hostname.includes("script.google.com") ||
    url.hostname.includes("googleusercontent.com")
  );
}

// Helper: cek apakah request aset statis
function isStaticAsset(url) {
  return /\.(?:css|js|mjs|png|jpg|jpeg|webp|svg|gif|ico|woff2?|json)$/i.test(
    url.pathname
  );
}

function isCacheableResponse(response) {
  return Boolean(response && response.ok && response.type === "basic");
}

// Fetch: strategi offline-ready
self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);

  // 1. Jangan cache panggilan dinamis Google Apps Script / JSONP
  if (isAppsScriptRequest(url)) {
    return;
  }

  // 2. Navigasi halaman (HTML): Network-first dengan fallback cache & offline.html
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (isCacheableResponse(response)) {
            const copy = response.clone();
            caches.open(RUNTIME_CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(async () => {
          const cachedPage =
            (await caches.match(request)) ||
            (await caches.match(request, { ignoreSearch: true }));
          if (cachedPage) return cachedPage;

          const cachedLogin = await caches.match("./login-Oi.html");
          if (cachedLogin) return cachedLogin;

          const cachedIndex = await caches.match("./index.html");
          if (cachedIndex) return cachedIndex;

          const offlinePage = await caches.match("./offline.html");
          if (offlinePage) return offlinePage;

          return new Response("Offline — koneksi internet tidak tersedia.", {
            status: 503,
            headers: { "Content-Type": "text/plain; charset=utf-8" }
          });
        })
    );
    return;
  }

  // 3. Aset statis satu origin: Cache-first + update di latar belakang + fallback aman
  if (url.origin === self.location.origin && isStaticAsset(url)) {
    event.respondWith(
      caches.match(request).then(async (cached) => {
        const networkFetch = fetch(request)
          .then((response) => {
            if (isCacheableResponse(response)) {
              const copy = response.clone();
              caches.open(RUNTIME_CACHE).then((cache) => cache.put(request, copy));
            }
            return response;
          })
          .catch(() => null);

        if (cached) {
          event.waitUntil(networkFetch);
          return cached;
        }

        const fresh = await networkFetch;
        if (fresh) return fresh;

        return new Response("Aset tidak tersedia saat offline.", {
          status: 504,
          headers: { "Content-Type": "text/plain; charset=utf-8" }
        });
      })
    );
  }
});
