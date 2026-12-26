// Shared functions, no dependency (Node 18 or later).
import { lookup } from "node:dns/promises";
export const ORIGIN = "https://openworldfrance.fr";

const PRIVATE = /^(0\.|10\.|127\.|169\.254\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.|100\.(6[4-9]|[7-9][0-9]|1[01][0-9]|12[0-7])\.|::|f[cd]|fe80)/i;

// Addresses come from a file written by a stranger: public https only, on every redirect.
async function publicUrl(url) {
  const u = new URL(url), h = u.hostname;
  if (u.protocol !== "https:" || !h.includes(".") || /^[0-9.]+$|^\[|\.(local|internal|localhost)$/.test(h)) throw new Error("address refused: " + h);
  const ips = await lookup(h, { all: true }).catch(() => []);
  if (ips.some(({ address }) => PRIVATE.test(address))) throw new Error("address refused (private network): " + h);
  return u;
}

// cors = true only if every hop allows reading from a browser
export async function fetchUrl(url, ms = 20000) {
  const signal = AbortSignal.timeout(ms);
  let u = await publicUrl(url), cors = true;
  for (let hop = 0; hop < 5; hop++) {
    const r = await fetch(u, { headers: { Origin: ORIGIN }, redirect: "manual", signal });
    cors = cors && ["*", ORIGIN].includes(r.headers.get("access-control-allow-origin"));
    const next = r.status >= 300 && r.status < 400 && r.headers.get("location");
    if (next) { u = await publicUrl(new URL(next, u)); continue; }
    if (!r.ok) throw new Error("HTTP " + r.status);
    r.cors = cors;
    return r;
  }
  throw new Error("too many redirects");
}
export const json = async (url, ms) => (await fetchUrl(url, ms)).json();

// Time (seconds) announced by a GTFS-RT feed: FeedMessage.header.timestamp
export function gtfsRtDate(bytes) {
  let p = 0;
  const varint = () => { let v = 0, d = 1, o; do { o = bytes[p++]; v += (o & 127) * d; d *= 128; } while (o & 128); return v; };
  const fields = (end, wanted) => {
    while (p < end) {
      const key = varint(), no = Math.floor(key / 8), type = key % 8;
      if (type === 0) { const v = varint(); if (no === wanted) return v; }
      else if (type === 2) { const n = varint(); if (no === wanted) return n; p += n; }
      else if (type === 1) p += 8;
      else if (type === 5) p += 4;
      else return null;
    }
    return null;
  };
  const size = fields(bytes.length, 1);
  return size == null ? null : fields(p + size, 3);
}

// Queries a live feed and tells what a browser will be able to do with it.
export async function testFeed(f) {
  const r = await fetchUrl(f.url);
  const cors = r.cors;
  let date = null;
  if (f.format === "gtfs-rt") date = gtfsRtDate(new Uint8Array(await r.arrayBuffer()));
  else if (f.format === "gbfs") date = (await r.json()).last_updated ?? null;
  else if (f.format === "json" || f.format === "geojson") await r.json();
  else await r.arrayBuffer();
  if (typeof date === "string") date = Date.parse(date) / 1000;
  return { cors, age: date ? Math.max(0, Math.round(Date.now() / 1000 - date)) : null };
}
