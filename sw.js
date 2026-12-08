// A Piedi service worker: makes the app installable and keeps the plan usable offline.
// App files: network first (so updates show up), cache as fallback.
// Map tiles are not cached here (OpenStreetMap's tile policy discourages offline caching).
const CACHE = "apiedi-v6";
const AUDIO_CACHE = "apiedi-audio"; // filled by the in-app "Download audio" button
const SHELL = [
  "./", "./index.html", "./manifest.webmanifest",
  "./cities/rome.js", "./cities/naples.js", "./cities/pompeii.js",
  "./icons/icon-192.png", "./icons/icon-512.png",
  "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js",
  "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css"
];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(SHELL.map(u => c.add(u).catch(() => {})))).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== AUDIO_CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.hostname.endsWith("tile.openstreetmap.org")) return; // let tiles go straight to the network
  const own = url.origin === location.origin;
  if (own && /\/audio\/.+\.mp3$/.test(url.pathname)) { e.respondWith(audio(req)); return; }
  const lib = url.hostname === "cdnjs.cloudflare.com" || url.hostname.endsWith("googleapis.com") || url.hostname.endsWith("gstatic.com");
  if (!own && !lib) return;
  e.respondWith(
    fetch(req).then(res => {
      if ((res.ok && res.status !== 206) || res.type === "opaque") { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || (req.mode === "navigate" ? caches.match("./index.html") : undefined)))
  );
});

// Audio: downloaded files first (works with no signal), network otherwise.
// Safari asks for byte ranges, so cached files are answered as 206 partial responses.
async function audio(req) {
  const hit = await caches.match(req.url, { ignoreSearch: true });
  if (!hit) return fetch(req);
  const range = req.headers.get("range");
  if (!range) return hit;
  const buf = await hit.arrayBuffer(), size = buf.byteLength;
  const m = /bytes=(\d*)-(\d*)/.exec(range) || [];
  let start = m[1] ? +m[1] : 0, end = m[2] ? Math.min(+m[2], size - 1) : size - 1;
  if (!m[1] && m[2]) { start = Math.max(0, size - +m[2]); end = size - 1; }
  const chunk = buf.slice(start, end + 1);
  return new Response(chunk, { status: 206, headers: { "Content-Type": "audio/mpeg", "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": String(chunk.byteLength), "Accept-Ranges": "bytes" } });
}
