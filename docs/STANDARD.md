🇬🇧 English · [🇫🇷 Français](STANDARD.fr.md)

# OpenWorld Standard, version 2 (proposal)

## In one sentence
A map is described in an `openworld.json` file: where it is, where its data comes from, and how to view it.

## Three tiers
| Tier | You provide | You get |
|---|---|---|
| 1 · Listed | the file and a link (demo or code) | your place on the map |
| 2 · Visible | plus a `.glb` model and its frame of reference | your model can be displayed |
| 3 · Connectable | plus a terrain matching IGN elevation along its edges | it can sit next to neighbouring maps |

**Live** label: at least one open feed answers with recent data.
The totem is optional.

## Any engine
- **Embedded map**: a glTF 2.0 model, made with the tool of your choice.
- **Self-hosted map**: it stays on your site, using WebGL, WebGPU or anything else.
- An installable application (Vulkan, Unreal…) is listed with a link.

A glTF file carries shapes and common materials, not your custom shaders.

## Frame of reference
- 1 unit = 1 metre. X points east, Y up, Z south.
- `frame.origin`: latitude, longitude (WGS 84) and altitude of point (0, 0, 0).
- `frame.vertical_datum`: `NGF-IGN69` in mainland France, `NGF-IGN78` in Corsica.
- The terrain mesh is named `terrain` or `ground`.

Version 2 relies on French public services for tier 3.

## Models
| Field | Use | Rules |
|---|---|---|
| `light` | web and mobile | 15 MB, 500,000 triangles, self-contained, no compression |
| `detailed` | optional | free (Meshopt, KTX2, instancing) |
| `tiles` | large cities, optional | [3D Tiles](https://github.com/CesiumGS/3d-tiles) (`tileset.json`) |

## Data: say what is true
Each source has a name, a licence and a **nature**:

| Value in the file | Meaning | Example |
|---|---|---|
| `measured` | measured in the field | LiDAR elevation |
| `observed` | seen and reproduced | façade based on a photo |
| `estimated` | computed or assumed | roof shape |
| `invented` | added for atmosphere | passers-by |

No data whose licence forbids redistribution (for example meshes extracted from Google Maps).

## Live data
| Data | Format | Where to find it |
|---|---|---|
| Buses and trams | GTFS-RT | [transport.data.gouv.fr](https://transport.data.gouv.fr) |
| Shared bikes | GBFS | same |
| Rivers | JSON | [Hub'Eau](https://hubeau.eaufrance.fr) |
| Weather | JSON | [Open-Meteo](https://open-meteo.com) (free for non-commercial use) |

Coverage varies from town to town. `tools/live.mjs` tells you what exists; check the licence of each feed.

Rules:
1. Show the source and the time of the data.
2. Stale data disappears or is flagged: never a fake "live".
3. A position computed between two readings is an estimate.
4. Never track identifiable people.
5. Never publish an access key.
6. Be gentle with public servers: cache.

Some feeds cannot be read from a browser: declare `"access": "relay"`. Example of a closed-list relay: [relay/worker.js](../relay/worker.js).

## What the validator checks, and what it does not
It checks the file, the light model, the elevation along the edges and the feeds' responses.
It judges neither likeness, nor the accuracy of sources, nor rights. Tier 3 only compares elevations: on flat ground, a horizontal offset can go unnoticed. Road and building continuity between neighbours is not checked. Human review is still needed.

## Moving from version 1
`commune` becomes `town` (`name`, `insee_code`); `carte` becomes `map`; `origine` and `emprise` become `frame.origin` and `frame.bounds` (`west`, `east`, `south`, `north`); `modele` becomes `models.light`; `sources` becomes `data` with a `nature`; `autorisation_affichage` becomes `display_permission`.

## Evolving the standard
Propose a change through an issue with a real case. Any breaking change bumps the version number.
