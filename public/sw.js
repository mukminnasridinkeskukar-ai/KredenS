/* KREDENS Kukar — Service Worker
 * Strategi:
 *  - Precache: shell aplikasi (/, offline, manifest, logo, ikon)
 *  - Runtime cache-first: aset statis (/_next/static, icons, font)
 *  - Navigasi halaman (HTML): stale-while-revalidate — tampilan instan dari
 *    cache, diperbarui senyap di latar. HTML hanyalah shell aplikasi (data
 *    SELALU live dari Supabase), sehingga aman dan navigasi terasa cepat.
 *  - API/Supabase: SELALU network (data kredensial tidak pernah di-cache
 *    sebagai sumber kebenaran — integritas data prioritas)
 */
/* PENTING: naikkan VERSION pada setiap rilis agar cache lama terhapus otomatis
 * oleh handler activate (tanpa ini pengguna menyimpan aset lama di perangkat).
 */
const VERSION = "kredens-v1.2.0-perf";
const STATIC_CACHE = `${VERSION}-static`;
const SHELL_CACHE = `${VERSION}-shell`;
const NAV_CACHE = `${VERSION}-nav`;

const SHELL_ASSETS = [
  "/",
  "/offline.html",
  "/manifest.webmanifest",
  "/logo.svg",
  "/logo-full.svg",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/maskable-512.png",
  "/icons/apple-touch-icon.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) => cache.addAll(SHELL_ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("message", (event) => {
  if (event.data === "SKIP_WAITING") self.skipWaiting();
});

function isStaticAsset(url) {
  return (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname === "/logo.svg" ||
    url.pathname === "/logo-full.svg" ||
    url.pathname.endsWith(".woff2")
  );
}

async function navigationStaleWhileRevalidate(event, req) {
  const cache = await caches.open(NAV_CACHE);
  const cached = await cache.match(req, { ignoreSearch: true });
  const revalidate = fetch(req)
    .then((res) => {
      if (res.ok) cache.put(req, res.clone());
      return res;
    })
    .catch(() => null);

  // Ada salinan cache: tampilkan LANGSUNG (navigasi instan), segarkan senyap.
  if (cached) {
    event.waitUntil(revalidate);
    return cached;
  }
  // Belum ada cache: tunggu jaringan; bila gagal → offline.html
  const res = await revalidate;
  if (res) return res;
  const offline = await cache.match("/offline.html", { ignoreSearch: true })
    || await caches.open(SHELL_CACHE).then((c) => c.match("/offline.html"));
  return offline || new Response("Koneksi internet terputus.", { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } });
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // Jangan pernah cache API Supabase / permintaan data
  if (url.pathname.includes("/rest/v1") || url.pathname.includes("/auth/v1") ||
      url.pathname.includes("/storage/v1") || url.pathname.includes("/functions/v1")) {
    return;
  }
  if (url.origin !== self.location.origin) return;

  // Aset statis: cache-first
  if (isStaticAsset(url)) {
    event.respondWith(
      caches.open(STATIC_CACHE).then(async (cache) => {
        const hit = await cache.match(req);
        if (hit) return hit;
        try {
          const res = await fetch(req);
          if (res.ok) cache.put(req, res.clone());
          return res;
        } catch {
          return new Response("", { status: 504 });
        }
      })
    );
    return;
  }

  // Navigasi halaman: stale-while-revalidate (instan dari cache, update di latar)
  if (req.mode === "navigate") {
    event.respondWith(navigationStaleWhileRevalidate(event, req));
  }
});
