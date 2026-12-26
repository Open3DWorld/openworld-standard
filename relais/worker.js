// Relais (Cloudflare Worker) pour un flux ouvert qu'un navigateur ne peut pas lire directement.
// La liste est fermée exprès : ne jamais en faire un proxy ouvert.
const FLUX = {
  "tram-montpellier": "https://gtfsproxy.e-tam.fr/COMMON/VehiclePosition.pb", // TaM, licence ODbL
};

export default {
  async fetch(requete) {
    const nom = new URL(requete.url).pathname.slice(1);
    if (!Object.hasOwn(FLUX, nom)) return new Response("flux inconnu", { status: 404 });
    if (requete.method !== "GET" && requete.method !== "HEAD") return new Response(null, { status: 405 });
    const r = await fetch(FLUX[nom], { cf: { cacheTtl: 15, cacheEverything: true } });
    return new Response(r.body, { status: r.status, headers: {
      "content-type": r.headers.get("content-type") || "application/octet-stream",
      "access-control-allow-origin": "*",
      "cache-control": "public, max-age=15",
    } });
  },
};
