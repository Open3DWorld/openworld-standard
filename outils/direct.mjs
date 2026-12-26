#!/usr/bin/env node
// Trouve les données ouvertes en direct d'une commune et les teste.
//   node outils/direct.mjs <code INSEE>
import { json, testerFlux } from "./commun.mjs";

const code = (process.argv[2] || "").toUpperCase();
if (!/^([0-9]{5}|2[AB][0-9]{3})$/.test(code)) { console.error("Usage : node outils/direct.mjs <code INSEE>"); process.exit(1); }
const c = await json("https://geo.api.gouv.fr/communes/" + code + "?fields=nom,centre,codeEpci");
const [lon, lat] = c.centre.coordinates;
console.error(c.nom + " : recherche des flux ouverts…");

const candidats = [{ type: "meteo", nom: "Météo (Open-Meteo)", format: "json", licence: "CC BY 4.0, gratuit en usage non commercial", fraicheur_max_s: 3600,
  url: "https://api.open-meteo.com/v1/forecast?latitude=" + lat.toFixed(4) + "&longitude=" + lon.toFixed(4) + "&current=temperature_2m,precipitation,cloud_cover,wind_speed_10m" }];

try {
  const d = 0.08, bbox = [lon - d, lat - d, lon + d, lat + d].map((v) => v.toFixed(4)).join(",");
  const r = await json("https://hubeau.eaufrance.fr/api/v2/hydrometrie/referentiel/stations?bbox=" + bbox + "&en_service=true&size=3");
  for (const s of r.data || []) candidats.push({ type: "eau", nom: "Niveau d'eau : " + s.libelle_station, format: "json", licence: "Licence Ouverte 2.0",
    url: "https://hubeau.eaufrance.fr/api/v2/hydrometrie/observations_tr?code_entite=" + s.code_station + "&grandeur_hydro=H&size=1" });
} catch (e) { console.error("Rivières : " + e.message); }

try {
  const jeux = await json("https://transport.data.gouv.fr/api/datasets", 60000);
  const couvre = (j) => [].concat(j.covered_area || []).some((z) => (z.type === "commune" && z.insee === code) || (z.type === "epci" && z.insee === c.codeEpci));
  for (const j of jeux.filter(couvre)) for (const r of j.resources || []) {
    const format = String(r.format).toLowerCase();
    const vehicules = format === "gtfs-rt" && (r.features || []).includes("vehicle_positions");
    if (!vehicules && format !== "gbfs") continue;
    candidats.push({ type: vehicules ? "transport" : "velos", nom: j.title, format, licence: j.licence, fraicheur_max_s: vehicules ? 120 : 600, url: r.url, origine: r.original_url });
  }
} catch (e) { console.error("Transports : " + e.message); }

const direct = [];
for (const { origine, ...f } of candidats) {
  try {
    const t = await testerFlux(f);
    direct.push({ ...f, acces: t.cors ? "direct" : "relais" });
    console.error("  ✓ " + f.nom + (t.cors ? "" : " (relais nécessaire)"));
  } catch (e) { console.error("  ✗ " + f.nom + " : " + e.message); }
}
console.error("\nBloc à coller dans openworld.json (vérifie chaque licence) :");
console.log(JSON.stringify({ direct }, null, 2));
