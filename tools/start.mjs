#!/usr/bin/env node
// Creates a first compliant map (IGN terrain and buildings) in the right frame of reference.
//   node tools/start.mjs <INSEE code> [folder] [--center lat,lon]
import fs from "node:fs";
import path from "node:path";
import { ShapeUtils, Vector2 } from "three";
import { json } from "./common.mjs";

const R = 350, N = 70;
const stop = (m) => { console.error(m); process.exit(1); };
const args = process.argv.slice(2), i0 = args.indexOf("--center");
const centre = i0 >= 0 ? (args.splice(i0, 2)[1] || "").split(",").map(Number) : null;
const code = (args[0] || "").toUpperCase(), folder = args[1] || "my-map";
if (!/^([0-9]{5}|2[AB][0-9]{3})$/.test(code) || (centre && !(centre.length === 2 && centre.every(Number.isFinite))))
  stop("Usage: node tools/start.mjs <INSEE code> [folder] [--center lat,lon]");
if (fs.existsSync(path.join(folder, "openworld.json"))) stop(folder + "/openworld.json already exists: nothing is overwritten.");

const commune = await json("https://geo.api.gouv.fr/communes/" + code + "?fields=nom,code,mairie,centre");
const [lon, lat] = (centre ? [centre[1], centre[0]] : (commune.mairie || commune.centre).coordinates).map((v) => +v.toFixed(6));
const ky = 111320, kx = ky * Math.cos(lat * Math.PI / 180), pas = 2 * R / (N - 1);
console.log(commune.nom + " : reading IGN data…");

const lons = [], lats = [];
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { lons.push((lon + (-R + i * pas) / kx).toFixed(6)); lats.push((lat + (-R + j * pas) / ky).toFixed(6)); }
const rep = await fetch("https://data.geopf.fr/altimetrie/1.0/calcul/alti/rest/elevation.json", { method: "POST", headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ lon: lons.join("|"), lat: lats.join("|"), resource: "ign_rge_alti_wld", delimiter: "|", zonly: "true" }) });
if (!rep.ok) stop("IGN elevations unavailable (" + rep.status + "): try again in a minute.");
const brut = (await rep.json()).elevations, valides = brut.filter((z) => z > -100);
if (!valides.length) stop("No IGN elevation at this place.");
const alt0 = Math.floor(Math.min(...valides) * 10) / 10;
const z = brut.map((v) => (v > -100 ? v : alt0) - alt0);

const bbox = [lon - R / kx, lat - R / ky, lon + R / kx, lat + R / ky].join(",") + ",CRS:84";
const bati = await json("https://data.geopf.fr/wfs/ows?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=BDTOPO_V3:batiment&OUTPUTFORMAT=application/json&SRSNAME=CRS:84&COUNT=4000&BBOX=" + bbox, 60000);

// frame: X east, Y up, Z south, in metres from the origin
const sol = [], murs = [], toits = [];
const tri = (t, ...pts) => { for (const [x, y, h] of pts) t.push(x, h, -y); };
const noeud = (i, j) => [-R + i * pas, -R + j * pas, z[j * N + i]];
for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) {
  tri(sol, noeud(i, j), noeud(i + 1, j), noeud(i + 1, j + 1));
  tri(sol, noeud(i, j), noeud(i + 1, j + 1), noeud(i, j + 1));
}
const terrain = ([x, y]) => noeud(Math.round((x + R) / pas), Math.round((y + R) / pas))[2];
const aire = (l) => l.reduce((s, [x, y], i) => { const [u, v] = l[(i + 1) % l.length]; return s + x * v - u * y; }, 0);
let poses = 0;
for (const f of bati.features) {
  const p = f.properties, h = p.hauteur || (p.nombre_d_etages ? p.nombre_d_etages * 3.1 : 5);
  for (const poly of f.geometry.type === "MultiPolygon" ? f.geometry.coordinates : [f.geometry.coordinates]) {
    const anneaux = poly.map((a) => a.slice(0, -1).map((q) => [(q[0] - lon) * kx, (q[1] - lat) * ky]));
    // building across the edge: left to the neighbouring map
    if (anneaux[0].length < 3 || anneaux[0].some(([x, y]) => Math.abs(x) > R || Math.abs(y) > R)) continue;
    const base = p.altitude_minimale_sol > -100 ? p.altitude_minimale_sol - alt0 : terrain(anneaux[0][0]), haut = base + h;
    anneaux.forEach((l, k) => {
      const o = (aire(l) > 0) === (k === 0) ? l : [...l].reverse();
      o.forEach((a, i) => { const b = o[(i + 1) % o.length]; tri(murs, [...a, base], [...b, base], [...b, haut]); tri(murs, [...a, base], [...b, haut], [...a, haut]); });
    });
    const v = anneaux.map((l) => l.map(([x, y]) => new Vector2(x, y))), tous = v.flat();
    for (const face of ShapeUtils.triangulateShape(v[0], v.slice(1))) {
      let [a, b, c] = face.map((i) => tous[i]);
      if ((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x) < 0) [b, c] = [c, b];
      tri(toits, [a.x, a.y, haut], [b.x, b.y, haut], [c.x, c.y, haut]);
    }
    poses++;
  }
}

function glb(parties) {
  const bin = [], vues = [], accessors = [], materials = [], meshes = [], nodes = [];
  let decalage = 0;
  parties.filter(([, , p]) => p.length).forEach(([name, rvb, points], i) => {
    const f = Float32Array.from(points), min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    f.forEach((v, k) => { min[k % 3] = Math.min(min[k % 3], v); max[k % 3] = Math.max(max[k % 3], v); });
    bin.push(Buffer.from(f.buffer));
    vues.push({ buffer: 0, byteOffset: decalage, byteLength: f.byteLength, target: 34962 });
    decalage += f.byteLength;
    accessors.push({ bufferView: i, componentType: 5126, count: f.length / 3, type: "VEC3", min, max });
    materials.push({ name, pbrMetallicRoughness: { baseColorFactor: [...rvb, 1], metallicFactor: 0, roughnessFactor: 1 } });
    meshes.push({ name, primitives: [{ attributes: { POSITION: i }, material: i }] });
    nodes.push({ name, mesh: i });
  });
  let j = Buffer.from(JSON.stringify({ asset: { version: "2.0", generator: "openworld-standard", copyright: "Data © IGN, Open Licence 2.0" },
    scene: 0, scenes: [{ nodes: nodes.map((_, i) => i) }], nodes, meshes, materials, accessors, bufferViews: vues, buffers: [{ byteLength: decalage }] }));
  j = Buffer.concat([j, Buffer.alloc((4 - j.length % 4) % 4, " ")]);
  const tete = (...n) => { const b = Buffer.alloc(n.length * 4); n.forEach((v, i) => b.writeUInt32LE(v, i * 4)); return b; };
  return Buffer.concat([tete(0x46546c67, 2, 28 + j.length + decalage, j.length, 0x4e4f534a), j, tete(decalage, 0x004e4942), ...bin]);
}

const A = "TO FILL", LO = "Licence Ouverte 2.0";
const sheet = {
  format: "openworld", version: 2,
  town: { name: commune.nom, insee_code: commune.code },
  map: { title: A, author: A, code: A + ": https://github.com/you/your-map", style: "low-poly" },
  licences: { code: A, models: A },
  frame: { origin: { lat, lon, altitude_m: alt0 }, bounds: { west: -R, east: R, south: -R, north: R },
    vertical_datum: /^2[AB]/.test(code) ? "NGF-IGN78" : /^9[78]/.test(code) ? "other" : "NGF-IGN69" },
  models: { light: "openworld/map.glb" },
  data: [
    { name: "IGN RGE ALTI (terrain)", licence: LO, nature: "measured" },
    { name: "IGN BD TOPO (building footprints and heights)", licence: LO, nature: "measured" },
    { name: "Flat roofs and missing heights", licence: LO, nature: "estimated" },
  ],
  live: [],
  display_permission: A + ": true to allow display",
};
fs.mkdirSync(path.join(folder, "openworld"), { recursive: true });
fs.writeFileSync(path.join(folder, sheet.models.light), glb([["terrain", [0.81, 0.71, 0.51], sol], ["walls", [0.9, 0.82, 0.69], murs], ["roofs", [0.69, 0.18, 0.07], toits]]));
fs.writeFileSync(path.join(folder, "openworld.json"), JSON.stringify(sheet, null, 2) + "\n");
console.log(poses + " buildings. Fill in " + folder + "/openworld.json, then: node tools/validate.mjs " + folder);
