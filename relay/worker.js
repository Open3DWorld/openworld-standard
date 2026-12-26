// Relay (Cloudflare Worker) for an open feed that a browser cannot read directly.
// The list is closed on purpose: never turn this into an open proxy.
const FEEDS = {
  "tram-montpellier": "https://gtfsproxy.e-tam.fr/COMMON/VehiclePosition.pb", // TaM, ODbL licence
};

export default {
  async fetch(request) {
    const name = new URL(request.url).pathname.slice(1);
    if (!Object.hasOwn(FEEDS, name)) return new Response("unknown feed", { status: 404 });
    if (request.method !== "GET" && request.method !== "HEAD") return new Response(null, { status: 405 });
    const r = await fetch(FEEDS[name], { cf: { cacheTtl: 15, cacheEverything: true } });
    return new Response(r.body, { status: r.status, headers: {
      "content-type": r.headers.get("content-type") || "application/octet-stream",
      "access-control-allow-origin": "*",
      "cache-control": "public, max-age=15",
    } });
  },
};
