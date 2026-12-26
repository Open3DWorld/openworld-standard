🇫🇷 Français · [🇬🇧 English](README.md)

# OpenWorld : des données ouvertes pour recréer le monde réel

Un format commun, proposé à la communauté, pour que des cartes 3D faites par des personnes différentes, avec des moteurs différents, puissent vivre sur une même carte.

![Une ville 3D construite avec des données ouvertes](docs/img/arbre-blanc.jpg)

**Trois idées :**
- **Réel** : le terrain et les bâtiments viennent de données publiques, pas de l'imagination.
- **En direct** : trams, vélos, rivières, météo peuvent animer la carte avec ce qui se passe maintenant.
- **Ouvert** : chaque source est citée avec sa licence. Ton moteur, tes choix.

## Essayer
~~~
npm install
node outils/demarrer.mjs 34301 ma-carte     # code INSEE de ta commune
node outils/direct.mjs 34301                # les flux en direct trouvés chez toi
node outils/verifier.mjs ma-carte           # ton palier
~~~

Le texte complet : [docs/STANDARD.fr.md](docs/STANDARD.fr.md). Un exemple : [format/exemple](format/exemple).

Outils sous licence MIT, texte du standard sous CC BY 4.0. Les données gardent leur propre licence.

## La méthode

Pour construire votre carte pas à pas : [La Méthode OpenWorldFrance](https://github.com/Open3DWorld/methode).

Capture : Montpellier en Pocket 3D, © Enzo Valvasori, non couverte par la licence MIT ; © IGN, © les contributeurs OpenStreetMap.
