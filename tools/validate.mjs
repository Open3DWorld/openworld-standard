#!/usr/bin/env node
// Checks a map and says which tier it reaches (docs/STANDARD.md).
//   node tools/validate.mjs <folder> [--offline]
import fs from "node:fs";
import path from "node:path";
import { readGlb } from "./glb.mjs";
import { json, fetchUrl, testFeed } from "./common.mjs";

const LIMIT = { bytes: 15e6, triangles: 500000, margin: 5, medianGap: 1, highGap: 3 };
const args = process.argv.slice(2), offline = args.includes("--offline");
const folder = path.resolve(args.find((a) => !a.startsWith("--")) || ".");
const errors = [], notes = [];
const nb = (v) => Math.round(v).toLocaleString("en-US");
const show = () => { for (const e of errors) console.log("✗", e); for (const a of notes) console.log("!", a); };
const stop = () => { show(); console.log("\n" + errors.length + " point(s) to fix."); process.exit(1); };

let man;
try { man = JSON.parse(fs.readFileSync(path.join(folder, "openworld.json"), "utf8")); }
catch (e) { errors.push("cannot read openworld.json: " + e.message); stop(); }

const schema = JSON.parse(fs.readFileSync(new URL("../format/openworld.schema.json", import.meta.url), "utf8"));
const type = (v) => Array.isArray(v) ? "array" : v === null ? "null" : typeof v;
const check = (v, s, where) => {
  if (typeof v === "string" && v.startsWith("TO FILL")) return errors.push(where + ": to fill in");
  if (s.const !== undefined && v !== s.const) return errors.push(where + ": must be " + JSON.stringify(s.const));
  if (s.enum && !s.enum.includes(v)) return errors.push(where + ": choose one of " + s.enum.join(", "));
  if (s.type && type(v) !== s.type) return errors.push((where || "openworld.json") + ": " + s.type + " expected");
  if (s.pattern && !new RegExp(s.pattern).test(v)) errors.push(where + ": value not recognised (" + v + ")");
  if (s.minLength && v.trim().length < s.minLength) errors.push(where + ": empty");
  if (s.minimum !== undefined && v < s.minimum) errors.push(where + ": minimum " + s.minimum);
  if (s.maximum !== undefined && v > s.maximum) errors.push(where + ": maximum " + s.maximum);
  if (s.minItems && v.length < s.minItems) errors.push(where + ": at least " + s.minItems + " item");
  if (s.items) v.forEach((x, i) => check(x, s.items, where + "[" + i + "]"));
  for (const k of s.required || []) if (v[k] === undefined) errors.push((where ? where + "." : "") + k + ": missing");
  for (const [k, sub] of Object.entries(s.properties || {})) if (v[k] !== undefined) check(v[k], sub, where ? where + "." + k : k);
};
check(man, schema, "");
if (!man?.map?.demo && !man?.map?.code) errors.push("map: at least one link is required (demo or code)");
if (man?.models && !man.frame) errors.push("frame: required as soon as a model is provided");
if (errors.length) stop();

const inFolder = (rel, name) => {
  const f = path.resolve(folder, rel);
  if (f.startsWith(folder + path.sep) && fs.existsSync(f)) return f;
  errors.push(name + ": file not found in the folder (" + rel + ")");
};
if (man.map.preview) inFolder(man.map.preview, "map.preview");
else notes.push("no preview image (map.preview)");

let tier = 1, summary = "";
const e = man.frame?.bounds, o = man.frame?.origin;
const f = man.models && inFolder(man.models.light, "models.light");
if (f) try {
  const m = readGlb(f), [x0, , z0] = m.min, [x1, , z1] = m.max;
  if (m.external) errors.push("models.light: embed textures and data inside the .glb");
  if (m.refused.length) errors.push("models.light: no " + m.refused.join(", ") + " (reserved for models.detailed)");
  if (m.bytes > LIMIT.bytes) errors.push("models.light: " + (m.bytes / 1e6).toFixed(1) + " MB, maximum 15 MB");
  if (!m.triangles) errors.push("models.light: no triangle");
  if (m.triangles > LIMIT.triangles) errors.push("models.light: " + nb(m.triangles) + " triangles, maximum " + nb(LIMIT.triangles));
  if (x0 < e.west - LIMIT.margin || x1 > e.east + LIMIT.margin || z0 < -e.north - LIMIT.margin || z1 > -e.south + LIMIT.margin)
    errors.push("the model goes beyond the bounds (metres? origin?)");
  if (x1 - x0 < (e.east - e.west) / 4 || z1 - z0 < (e.north - e.south) / 4) errors.push("the model covers only a small part of the bounds (Y = height, metres)");
  summary = nb(m.triangles) + " triangles, " + (m.bytes / 1e6).toFixed(1) + " MB";
  if (!errors.length) tier = 2;

  // Tier 3: along the edges of the bounds, the terrain must follow the IGN elevation.
  const sides = [([x]) => x - e.west, ([x]) => e.east - x, ([, , z]) => z + e.north, ([, , z]) => -e.south - z];
  const edge = m.ground.filter((p) => sides.some((d) => Math.abs(d(p)) < 6));
  const covered = sides.every((d) => m.ground.filter((p) => Math.abs(d(p)) < 6).length >= 3);
  if (tier === 2 && man.frame.vertical_datum === "other") notes.push("tier 3: an NGF vertical datum is required");
  else if (tier === 2 && (edge.length < 12 || !covered)) notes.push("tier 3: name the terrain mesh \"terrain\" or \"ground\", up to the edges of the bounds");
  else if (tier === 2 && offline) notes.push("tier 3 not checked (--offline)");
  else if (tier === 2) {
    const step = edge.length / Math.min(40, edge.length), pts = [];
    for (let i = 0; i < edge.length; i += step) pts.push(edge[Math.floor(i)]);
    const ky = 111320, kx = ky * Math.cos(o.lat * Math.PI / 180);
    const u = new URL("https://data.geopf.fr/altimetrie/1.0/calcul/alti/rest/elevation.json");
    u.search = new URLSearchParams({ lon: pts.map(([x]) => (o.lon + x / kx).toFixed(6)).join("|"), lat: pts.map(([, , z]) => (o.lat - z / ky).toFixed(6)).join("|"), resource: "ign_rge_alti_wld", delimiter: "|", zonly: "true" });
    try {
      const alt = (await json(u)).elevations;
      const gaps = pts.map(([, y], i) => alt[i] > -100 ? Math.abs(o.altitude_m + y - alt[i]) : null).filter((v) => v != null).sort((a, b) => a - b);
      const median = gaps[Math.floor(gaps.length / 2)], high = gaps[Math.floor(gaps.length * 0.9)];
      if (gaps.length >= 12 && median <= LIMIT.medianGap && high <= LIMIT.highGap) { tier = 3; summary += ", edges within " + median.toFixed(1) + " m of IGN"; }
      else notes.push("tier 3: median gap at the edges " + (median == null ? "cannot be measured" : median.toFixed(1) + " m, 9 points out of 10 under " + high.toFixed(1) + " m") + " (maximum " + LIMIT.medianGap + " m and " + LIMIT.highGap + " m)");
    } catch (err) { notes.push("tier 3 not checked (IGN service: " + err.message + ")"); }
  }
} catch (err) { errors.push("models.light: " + err.message); }

if (man.models?.detailed) inFolder(man.models.detailed, "models.detailed");
if (man.models?.tiles) {
  const t = inFolder(man.models.tiles, "models.tiles");
  if (t) try { const s = JSON.parse(fs.readFileSync(t, "utf8")); if (!s.asset?.version || !s.root) throw new Error("not a 3D Tiles tileset"); }
  catch (err) { errors.push("models.tiles: " + err.message); }
}

let alive = false;
if (!offline) {
  try {
    const c = await json("https://geo.api.gouv.fr/communes/" + man.town.insee_code + "?fields=nom");
    if (c.nom !== man.town.name) notes.push("town.name: INSEE gives \"" + c.nom + "\"");
  } catch (err) { notes.push("town not checked (" + err.message + ")"); }
  if (man.map.demo) try { await fetchUrl(man.map.demo); } catch (err) { errors.push("map.demo unreachable: " + err.message); }
  for (const feed of man.live || []) {
    const label = "live \"" + feed.name + "\": ";
    if (feed.access === "key") { notes.push(label + "key required, not tested (never publish a key)"); continue; }
    try {
      const t = await testFeed(feed), max = feed.max_age_s;
      if (feed.access === "direct" && !t.cors) errors.push(label + "a browser cannot read it, declare access = relay");
      else if (max && t.age == null) notes.push(label + "the feed does not announce its time");
      else if (max && t.age > max) notes.push(label + "too old (" + t.age + " s)");
      else { if (max && t.age != null) alive = true; notes.push(label + "answers" + (t.age == null ? "" : ", data " + t.age + " s old") + (t.cors ? "" : ", relay needed")); }
    } catch (err) { notes.push(label + "no answer (" + err.message + ")"); }
  }
}

if (errors.length) stop();
show();
const NAMES = ["", "1 · Listed", "2 · Visible", "3 · Connectable"];
console.log("\n✓ Tier " + NAMES[tier] + (alive ? " · Live" : "") + (summary ? " (" + summary + ")" : ""));
