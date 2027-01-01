// Cloudflare Worker "running-dark" behind https://runningdark.projectbase.tech (free plan).
// Serves the web build in deploy/running-dark, pinned to one commit of this repository. Each file is
// copied into the Worker's own storage (KV) the first time it is asked for, so after that the site
// doesn't depend on GitHub, or on the repository being public.
// To update: npm run build:running, copy dist-running into deploy/running-dark (running-dark.html as
// index.html), commit and push, redeploy this with SHA set to that commit and the new names in FILES,
// then open every file once.
const SHA = "REPLACE_WITH_COMMIT";
const ORIGIN = `https://raw.githubusercontent.com/ekansh2112/galewake/${SHA}/deploy/running-dark`;
const FILES = ["/index.html", "REPLACE_WITH_FILES"];
const TYPES = { html: "text/html; charset=utf-8", js: "text/javascript; charset=utf-8", css: "text/css; charset=utf-8", png: "image/png", jpg: "image/jpeg", woff2: "font/woff2", txt: "text/plain; charset=utf-8", webmanifest: "application/manifest+json" };

export default {
  async fetch(request, env) {
    if (request.method !== "GET" && request.method !== "HEAD") return new Response("Method not allowed", { status: 405 });
    const { pathname } = new URL(request.url);
    const path = pathname === "/" ? "/index.html" : pathname;
    if (!FILES.includes(path)) return new Response("Not found", { status: 404 });
    const hashed = path.startsWith("/assets/");
    const etag = `"${SHA.slice(0, 12)}"`;
    if (request.headers.get("If-None-Match") === etag) return new Response(null, { status: 304, headers: { ETag: etag } });
    const key = SHA + path;
    let body = await env.FILES.get(key, "arrayBuffer");
    if (!body) {
      const from = await fetch(ORIGIN + path);
      if (!from.ok) return new Response("Not available right now", { status: 502 });
      body = await from.arrayBuffer();
      await env.FILES.put(key, body);
    }
    return new Response(request.method === "HEAD" ? null : body, {
      headers: {
        "Content-Type": TYPES[path.split(".").pop()],
        "Cache-Control": hashed ? "public, max-age=31536000, immutable" : "no-cache",
        ETag: etag,
        "X-Content-Type-Options": "nosniff",
        "Referrer-Policy": "no-referrer",
        "Content-Security-Policy": "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; frame-ancestors 'self'",
      },
    });
  },
};
