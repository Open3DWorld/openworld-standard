#!/usr/bin/env node
// Vérifie une carte et dit quel palier elle atteint (docs/STANDARD.md).
//   node outils/verifier.mjs <dossier> [--hors-ligne]
import fs from "node:fs";
import path from "node:path";
import { lireGlb } from "./glb.mjs";
import { json, lire, testerFlux } from "./commun.mjs";

const LIMITE = { octets: 15e6, triangles: 500000, marge: 5, ecartMedian: 1, ecartFort: 3 };
const args = process.argv.slice(2), horsLigne = args.includes("--hors-ligne");
const dossier = path.resolve(args.find((a) => !a.startsWith("--")) || ".");
const erreurs = [], avis = [];
const nb = (v) => Math.round(v).toLocaleString("fr-FR");
const afficher = () => { for (const e of erreurs) console.log("✗", e); for (const a of avis) console.log("!", a); };
const stop = () => { afficher(); console.log("\n" + erreurs.length + " point(s) à corriger."); process.exit(1); };

let man;
try { man = JSON.parse(fs.readFileSync(path.join(dossier, "openworld.json"), "utf8")); }
catch (e) { erreurs.push("openworld.json illisible : " + e.message); stop(); }

const schema = JSON.parse(fs.readFileSync(new URL("../format/openworld.schema.json", import.meta.url), "utf8"));
const type = (v) => Array.isArray(v) ? "array" : v === null ? "null" : typeof v;
const controle = (v, s, ou) => {
  if (typeof v === "string" && v.startsWith("À REMPLIR")) return erreurs.push(ou + " : à remplir");
  if (s.const !== undefined && v !== s.const) return erreurs.push(ou + " : doit valoir " + JSON.stringify(s.const));
  if (s.enum && !s.enum.includes(v)) return erreurs.push(ou + " : choisir parmi " + s.enum.join(", "));
  if (s.type && type(v) !== s.type) return erreurs.push((ou || "openworld.json") + " : " + s.type + " attendu");
  if (s.pattern && !new RegExp(s.pattern).test(v)) erreurs.push(ou + " : valeur non reconnue (" + v + ")");
  if (s.minLength && v.trim().length < s.minLength) erreurs.push(ou + " : vide");
  if (s.minimum !== undefined && v < s.minimum) erreurs.push(ou + " : minimum " + s.minimum);
  if (s.maximum !== undefined && v > s.maximum) erreurs.push(ou + " : maximum " + s.maximum);
  if (s.minItems && v.length < s.minItems) erreurs.push(ou + " : au moins " + s.minItems + " élément");
  if (s.items) v.forEach((x, i) => controle(x, s.items, ou + "[" + i + "]"));
  for (const k of s.required || []) if (v[k] === undefined) erreurs.push((ou ? ou + "." : "") + k + " : manquant");
  for (const [k, sous] of Object.entries(s.properties || {})) if (v[k] !== undefined) controle(v[k], sous, ou ? ou + "." + k : k);
};
controle(man, schema, "");
if (!man?.carte?.demo && !man?.carte?.code) erreurs.push("carte : il faut au moins un lien (demo ou code)");
if (man?.modeles && !man.repere) erreurs.push("repere : obligatoire dès qu'un modèle est fourni");
if (erreurs.length) stop();

const fichier = (rel, nom) => {
  const f = path.resolve(dossier, rel);
  if (f.startsWith(dossier + path.sep) && fs.existsSync(f)) return f;
  erreurs.push(nom + " : fichier introuvable dans le dossier (" + rel + ")");
};
if (man.carte.apercu) fichier(man.carte.apercu, "carte.apercu");
else avis.push("pas d'image d'aperçu (carte.apercu)");

let palier = 1, resume = "";
const e = man.repere?.emprise, o = man.repere?.origine;
const f = man.modeles && fichier(man.modeles.leger, "modeles.leger");
if (f) try {
  const m = lireGlb(f), [x0, , z0] = m.min, [x1, , z1] = m.max;
  if (m.externes) erreurs.push("modeles.leger : intègre les textures et les données dans le .glb");
  if (m.refusees.length) erreurs.push("modeles.leger : pas de " + m.refusees.join(", ") + " (réservé à modeles.detaille)");
  if (m.octets > LIMITE.octets) erreurs.push("modeles.leger : " + (m.octets / 1e6).toFixed(1) + " Mo, maximum 15 Mo");
  if (!m.triangles) erreurs.push("modeles.leger : aucun triangle");
  if (m.triangles > LIMITE.triangles) erreurs.push("modeles.leger : " + nb(m.triangles) + " triangles, maximum " + nb(LIMITE.triangles));
  if (x0 < e.ouest - LIMITE.marge || x1 > e.est + LIMITE.marge || z0 < -e.nord - LIMITE.marge || z1 > -e.sud + LIMITE.marge)
    erreurs.push("le modèle dépasse l'emprise (unités en mètres ? origine ?)");
  if (x1 - x0 < (e.est - e.ouest) / 4 || z1 - z0 < (e.nord - e.sud) / 4) erreurs.push("le modèle n'occupe qu'une petite partie de l'emprise (Y = hauteur, mètres)");
  resume = nb(m.triangles) + " triangles, " + (m.octets / 1e6).toFixed(1) + " Mo";
  if (!erreurs.length) palier = 2;

  // Palier 3 : au bord de l'emprise, le terrain doit suivre l'altitude de l'IGN.
  const cotes = [([x]) => x - e.ouest, ([x]) => e.est - x, ([, , z]) => z + e.nord, ([, , z]) => -e.sud - z];
  const bord = m.sol.filter((p) => cotes.some((d) => Math.abs(d(p)) < 6));
  const couvert = cotes.every((d) => m.sol.filter((p) => Math.abs(d(p)) < 6).length >= 3);
  if (palier === 2 && man.repere.reference_verticale === "autre") avis.push("palier 3 : référence verticale NGF requise");
  else if (palier === 2 && (bord.length < 12 || !couvert)) avis.push("palier 3 : nomme « sol » ou « terrain » le maillage du terrain, jusqu'au bord de l'emprise");
  else if (palier === 2 && horsLigne) avis.push("palier 3 non contrôlé (--hors-ligne)");
  else if (palier === 2) {
    const pas = bord.length / Math.min(40, bord.length), pts = [];
    for (let i = 0; i < bord.length; i += pas) pts.push(bord[Math.floor(i)]);
    const ky = 111320, kx = ky * Math.cos(o.lat * Math.PI / 180);
    const u = new URL("https://data.geopf.fr/altimetrie/1.0/calcul/alti/rest/elevation.json");
    u.search = new URLSearchParams({ lon: pts.map(([x]) => (o.lon + x / kx).toFixed(6)).join("|"), lat: pts.map(([, , z]) => (o.lat - z / ky).toFixed(6)).join("|"), resource: "ign_rge_alti_wld", delimiter: "|", zonly: "true" });
    try {
      const alt = (await json(u)).elevations;
      const ecarts = pts.map(([, y], i) => alt[i] > -100 ? Math.abs(o.altitude_m + y - alt[i]) : null).filter((v) => v != null).sort((a, b) => a - b);
      const median = ecarts[Math.floor(ecarts.length / 2)];
      const fort = ecarts[Math.floor(ecarts.length * 0.9)];
      if (ecarts.length >= 12 && median <= LIMITE.ecartMedian && fort <= LIMITE.ecartFort) { palier = 3; resume += ", bords à " + median.toFixed(1) + " m de l'IGN"; }
      else avis.push("palier 3 : écart médian aux bords " + (median == null ? "non mesurable" : median.toFixed(1) + " m, 9 points sur 10 sous " + fort.toFixed(1) + " m") + " (maximum " + LIMITE.ecartMedian + " m et " + LIMITE.ecartFort + " m)");
    } catch (err) { avis.push("palier 3 non contrôlé (service IGN : " + err.message + ")"); }
  }
} catch (err) { erreurs.push("modeles.leger : " + err.message); }

if (man.modeles?.detaille) fichier(man.modeles.detaille, "modeles.detaille");
if (man.modeles?.tuiles) {
  const t = fichier(man.modeles.tuiles, "modeles.tuiles");
  if (t) try { const s = JSON.parse(fs.readFileSync(t, "utf8")); if (!s.asset?.version || !s.root) throw new Error("ce n'est pas un tileset 3D Tiles"); }
  catch (err) { erreurs.push("modeles.tuiles : " + err.message); }
}

let vivante = false;
if (!horsLigne) {
  try {
    const c = await json("https://geo.api.gouv.fr/communes/" + man.commune.code_insee + "?fields=nom");
    if (c.nom !== man.commune.nom) avis.push("commune.nom : l'INSEE donne « " + c.nom + " »");
  } catch (err) { avis.push("commune non vérifiée (" + err.message + ")"); }
  if (man.carte.demo) try { await lire(man.carte.demo); } catch (err) { erreurs.push("carte.demo injoignable : " + err.message); }
  for (const flux of man.direct || []) {
    if (flux.acces === "cle") { avis.push("direct « " + flux.nom + " » : clé requise, non testé (ne jamais publier de clé)"); continue; }
    try {
      const t = await testerFlux(flux), max = flux.fraicheur_max_s;
      if (flux.acces === "direct" && !t.cors) erreurs.push("direct « " + flux.nom + " » : un navigateur ne peut pas le lire, déclare acces = relais");
      else if (max && t.age == null) avis.push("direct « " + flux.nom + " » : le flux n'annonce pas sa date");
      else if (max && t.age > max) avis.push("direct « " + flux.nom + " » : trop ancien (" + t.age + " s)");
      else { if (max && t.age != null) vivante = true; avis.push("direct « " + flux.nom + " » : répond" + (t.age == null ? "" : ", données de " + t.age + " s") + (t.cors ? "" : ", relais nécessaire")); }
    } catch (err) { avis.push("direct « " + flux.nom + " » : ne répond pas (" + err.message + ")"); }
  }
}

if (erreurs.length) stop();
afficher();
const NOMS = ["", "1 · Référencée", "2 · Visible", "3 · Raccordable"];
console.log("\n✓ Palier " + NOMS[palier] + (vivante ? " · En direct" : "") + (resume ? " (" + resume + ")" : ""));
