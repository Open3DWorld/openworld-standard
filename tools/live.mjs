#!/usr/bin/env node
// Finds the open live data of a French town and tests it.
//   node tools/live.mjs <INSEE code>
import { json, testFeed } from "./common.mjs";

const code = (process.argv[2] || "").toUpperCase();
if (!/^([0-9]{5}|2[AB][0-9]{3})$/.test(code)) { console.error("Usage: node tools/live.mjs <INSEE code>"); process.exit(1); }
const c = await json("https://geo.api.gouv.fr/communes/" + code + "?fields=nom,centre,codeEpci");
const [lon, lat] = c.centre.coordinates;
console.error(c.nom + ": looking for open feeds…");

const candidates = [{ type: "weather", name: "Weather (Open-Meteo)", format: "json", licence: "CC BY 4.0, free for non-commercial use", max_age_s: 3600,
  url: "https://api.open-meteo.com/v1/forecast?latitude=" + lat.toFixed(4) + "&longitude=" + lon.toFixed(4) + "&current=temperature_2m,precipitation,cloud_cover,wind_speed_10m" }];

try {
  const d = 0.08, bbox = [lon - d, lat - d, lon + d, lat + d].map((v) => v.toFixed(4)).join(",");
  const r = await json("https://hubeau.eaufrance.fr/api/v2/hydrometrie/referentiel/stations?bbox=" + bbox + "&en_service=true&size=3");
  for (const s of r.data || []) candidates.push({ type: "water", name: "Water level: " + s.libelle_station, format: "json", licence: "Licence Ouverte 2.0",
    url: "https://hubeau.eaufrance.fr/api/v2/hydrometrie/observations_tr?code_entite=" + s.code_station + "&grandeur_hydro=H&size=1" });
} catch (e) { console.error("Rivers: " + e.message); }

try {
  const sets = await json("https://transport.data.gouv.fr/api/datasets", 60000);
  const covers = (j) => [].concat(j.covered_area || []).some((z) => (z.type === "commune" && z.insee === code) || (z.type === "epci" && z.insee === c.codeEpci));
  for (const j of sets.filter(covers)) for (const r of j.resources || []) {
    const format = String(r.format).toLowerCase();
    const vehicles = format === "gtfs-rt" && (r.features || []).includes("vehicle_positions");
    if (!vehicles && format !== "gbfs") continue;
    candidates.push({ type: vehicles ? "transit" : "bikes", name: j.title, format, licence: j.licence, max_age_s: vehicles ? 120 : 600, url: r.url });
  }
} catch (e) { console.error("Transit: " + e.message); }

const live = [];
for (const f of candidates) {
  try {
    const t = await testFeed(f);
    live.push({ ...f, access: t.cors ? "direct" : "relay" });
    console.error("  ✓ " + f.name + (t.cors ? "" : " (relay needed)"));
  } catch (e) { console.error("  ✗ " + f.name + ": " + e.message); }
}
console.error("\nBlock to paste into openworld.json (check each licence):");
console.log(JSON.stringify({ live }, null, 2));
