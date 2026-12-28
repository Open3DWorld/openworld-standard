🇫🇷 Français · [🇬🇧 English](README.md)

# OpenWorld : des données ouvertes pour recréer le monde réel

**Documentation : <https://doc.openworldfrance.fr>**

Un format commun, proposé à la communauté, pour que des cartes 3D faites par des personnes différentes, avec des moteurs différents, puissent vivre sur une même carte.

![Une ville 3D construite avec des données ouvertes](docs/img/arbre-blanc.jpg)

**Trois idées :**
- **Réel** : le terrain et les bâtiments viennent de données publiques, pas de l'imagination.
- **En direct** : trams, vélos, rivières, météo peuvent animer la carte avec ce qui se passe maintenant.
- **Ouvert** : chaque source est citée avec sa licence. Ton moteur, tes choix.

## Essayer
~~~
npm install
node tools/start.mjs 34301 my-map     # code INSEE de ta commune
node tools/live.mjs 34301                # les flux en direct trouvés chez toi
node tools/validate.mjs my-map           # ton palier
~~~

Le texte complet : [docs/STANDARD.fr.md](docs/STANDARD.fr.md). Un exemple : [format/example](format/example).

Outils sous licence MIT, texte du standard sous CC BY 4.0. Les données gardent leur propre licence.

## La méthode

Pour construire votre carte pas à pas : [La Méthode OpenWorldFrance](https://github.com/Open3DWorld/methode).

Capture : Montpellier en Pocket 3D, © OpenWorldFrance, non couverte par la licence MIT ; © IGN, © les contributeurs OpenStreetMap.
