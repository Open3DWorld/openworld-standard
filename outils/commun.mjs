// Fonctions partagées, sans dépendance (Node 18 ou plus).
import { lookup } from "node:dns/promises";
export const ORIGINE = "https://openworldfrance.fr";

const PRIVE = /^(0\.|10\.|127\.|169\.254\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.|100\.(6[4-9]|[7-9][0-9]|1[01][0-9]|12[0-7])\.|::|f[cd]|fe80)/i;

// Les adresses viennent d'un fichier écrit par un inconnu : https public seulement, à chaque redirection.
async function publique(url) {
  const u = new URL(url), h = u.hostname;
  if (u.protocol !== "https:" || !h.includes(".") || /^[0-9.]+$|^\[|\.(local|internal|localhost)$/.test(h)) throw new Error("adresse refusée : " + h);
  const ips = await lookup(h, { all: true }).catch(() => []);
  if (ips.some(({ address }) => PRIVE.test(address))) throw new Error("adresse refusée (réseau privé) : " + h);
  return u;
}

// cors = vrai seulement si chaque étape autorise la lecture depuis un navigateur
export async function lire(url, ms = 20000) {
  const signal = AbortSignal.timeout(ms);
  let u = await publique(url), cors = true;
  for (let saut = 0; saut < 5; saut++) {
    const r = await fetch(u, { headers: { Origin: ORIGINE }, redirect: "manual", signal });
    cors = cors && ["*", ORIGINE].includes(r.headers.get("access-control-allow-origin"));
    const suite = r.status >= 300 && r.status < 400 && r.headers.get("location");
    if (suite) { u = await publique(new URL(suite, u)); continue; }
    if (!r.ok) throw new Error("HTTP " + r.status);
    r.cors = cors;
    return r;
  }
  throw new Error("trop de redirections");
}
export const json = async (url, ms) => (await lire(url, ms)).json();

// Date (en secondes) annoncée par un flux GTFS-RT : FeedMessage.header.timestamp
export function dateGtfsRt(octets) {
  let p = 0;
  const varint = () => { let v = 0, d = 1, o; do { o = octets[p++]; v += (o & 127) * d; d *= 128; } while (o & 128); return v; };
  const champs = (fin, voulu) => {
    while (p < fin) {
      const cle = varint(), no = Math.floor(cle / 8), type = cle % 8;
      if (type === 0) { const v = varint(); if (no === voulu) return v; }
      else if (type === 2) { const n = varint(); if (no === voulu) return n; p += n; }
      else if (type === 1) p += 8;
      else if (type === 5) p += 4;
      else return null;
    }
    return null;
  };
  const taille = champs(octets.length, 1);
  return taille == null ? null : champs(p + taille, 3);
}

// Interroge un flux en direct et dit ce qu'un navigateur pourra en faire.
export async function testerFlux(f) {
  const r = await lire(f.url);
  const cors = r.cors;
  let date = null;
  if (f.format === "gtfs-rt") date = dateGtfsRt(new Uint8Array(await r.arrayBuffer()));
  else if (f.format === "gbfs") date = (await r.json()).last_updated ?? null;
  else if (f.format === "json" || f.format === "geojson") await r.json();
  else await r.arrayBuffer();
  if (typeof date === "string") date = Date.parse(date) / 1000;
  return { cors, age: date ? Math.max(0, Math.round(Date.now() / 1000 - date)) : null };
}
