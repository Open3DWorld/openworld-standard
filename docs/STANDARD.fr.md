🇫🇷 Français · [🇬🇧 English](STANDARD.md)

# Standard OpenWorld, version 2 (proposition)

## En une phrase
Une carte se décrit dans un fichier `openworld.json` : où elle est, d'où viennent ses données, et comment la voir.

## Trois paliers
| Palier | Tu fournis | Tu obtiens |
|---|---|---|
| 1 · Référencée | la fiche et un lien (démo ou code) | ta place sur la carte |
| 2 · Visible | en plus, un modèle `.glb` et son repère | ton modèle peut être affiché |
| 3 · Raccordable | en plus, un terrain qui colle à l'altitude de l'IGN aux bords | il peut jouxter les cartes voisines |

Mention **En direct** : au moins un flux ouvert répond avec des données récentes.
Le totem est facultatif.

## Tous les moteurs
- **Carte intégrée** : un modèle glTF 2.0, créé avec l'outil de ton choix.
- **Carte chez toi** : elle reste sur ton site, avec WebGL, WebGPU ou autre.
- Une application à installer (Vulkan, Unreal…) se référence avec un lien.

Le fichier glTF transporte formes et matériaux courants, pas tes shaders maison.

## Le repère
- 1 unité = 1 mètre. X vers l'est, Y vers le haut, Z vers le sud.
- `origine` : latitude, longitude (WGS 84) et altitude du point (0, 0, 0).
- `reference_verticale` : `NGF-IGN69` en métropole continentale, `NGF-IGN78` en Corse.
- Le maillage du terrain se nomme `sol` ou `terrain`.

## Les modèles
| Champ | Usage | Règles |
|---|---|---|
| `leger` | web et mobile | 15 Mo, 500 000 triangles, tout intégré, sans compression |
| `detaille` | facultatif | libre (Meshopt, KTX2, instances) |
| `tuiles` | grandes villes, facultatif | [3D Tiles](https://github.com/CesiumGS/3d-tiles) (`tileset.json`) |

## Les données : dire ce qui est vrai
Chaque source a un nom, une licence et une **nature** :

| Nature | Sens | Exemple |
|---|---|---|
| `mesure` | relevé sur le terrain | altitude LiDAR |
| `observation` | vu et reproduit | façade d'après une photo |
| `estimation` | calculé ou supposé | forme d'un toit |
| `invention` | ajouté pour l'ambiance | passants |

Pas de données dont la licence interdit la redistribution (par exemple des maillages extraits de Google Maps).

## Le direct
| Donnée | Format | Où la trouver |
|---|---|---|
| Bus et trams | GTFS-RT | [transport.data.gouv.fr](https://transport.data.gouv.fr) |
| Vélos en libre-service | GBFS | idem |
| Rivières | JSON | [Hub'Eau](https://hubeau.eaufrance.fr) |
| Météo | JSON | [Open-Meteo](https://open-meteo.com) (usage non commercial gratuit) |

La couverture varie d'une commune à l'autre. `outils/direct.mjs` dit ce qui existe ; vérifie la licence de chaque flux.

Règles :
1. Afficher la source et l'heure de la donnée.
2. Une donnée périmée disparaît ou se signale : jamais de faux « direct ».
3. Une position calculée entre deux relevés est une estimation.
4. Ne jamais suivre des personnes identifiables.
5. Ne jamais publier de clé d'accès.
6. Ménager les serveurs publics : mettre en cache.

Certains flux ne se lisent pas depuis un navigateur : déclarer `"acces": "relais"`. Exemple de relais à liste fermée : [relais/worker.js](../relais/worker.js).

## Ce que le vérificateur contrôle, et ce qu'il ne contrôle pas
Il contrôle la fiche, le modèle léger, l'altitude aux bords et la réponse des flux.
Il ne juge ni la ressemblance, ni l'exactitude des sources, ni les droits. Le palier 3 ne compare que les altitudes : en terrain plat, un décalage horizontal peut passer. La continuité des routes et des bâtiments entre voisines n'est pas vérifiée. Une relecture humaine reste nécessaire.

## Passer de la version 1
`origine` et `emprise` vont dans `repere` ; `modele` devient `modeles.leger` ; `sources` devient `donnees` avec une `nature`.

## Faire évoluer le standard
Proposer un changement par une « issue » avec un cas réel. Toute rupture de compatibilité change le numéro de version.
