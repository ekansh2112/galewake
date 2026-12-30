// Cloudflare Worker "galewake" behind https://galewake.projectbase.tech (free plan).
// Serves the web demo build committed to the web-demo branch, pinned to one commit.
// To update: build, commit dist (without .map files) to web-demo, then redeploy this
// Worker with SHA set to that commit.
const SHA = "REPLACE_WITH_WEB_DEMO_COMMIT";
const ORIGIN = "https://raw.githubusercontent.com/ekansh2112/galewake/" + SHA;
const TYPES = {
  html: "text/html; charset=utf-8",
  js: "text/javascript; charset=utf-8",
  json: "application/json",
  png: "image/png",
  woff2: "font/woff2",
  txt: "text/plain; charset=utf-8",
  css: "text/css; charset=utf-8",
};
// Only Vite's hashed bundles may be cached by browsers; other files keep their names
// between builds, so browsers revalidate them against the build commit.
export default {
  async fetch(request) {
    if (request.method !== "GET" && request.method !== "HEAD") return new Response("Method not allowed", { status: 405 });
    const url = new URL(request.url);
    const path = url.pathname === "/" ? "/index.html" : url.pathname;
    const ext = path.split(".").pop();
    if (!TYPES[ext] || path.includes("..")) return new Response("Not found", { status: 404 });
    const etag = '"' + SHA.slice(0, 12) + '"';
    const hashed = /^\/assets\/index-[A-Za-z0-9_-]+\.js$/.test(path);
    if (!hashed && request.headers.get("If-None-Match") === etag) return new Response(null, { status: 304, headers: { ETag: etag } });
    const upstream = await fetch(ORIGIN + path, { cf: { cacheTtl: 86400, cacheEverything: true } });
    if (!upstream.ok) return new Response("Not found", { status: 404 });
    return new Response(upstream.body, {
      headers: {
        "Content-Type": TYPES[ext],
        "Cache-Control": hashed ? "public, max-age=31536000, immutable" : "no-cache",
        ETag: etag,
        "X-Content-Type-Options": "nosniff",
      },
    });
  },
};
