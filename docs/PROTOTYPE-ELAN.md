# Prototype « élan » : compte rendu

> **Prototype jetable, à ne pas fusionner tel quel.** Branche `claude/happy-bardeen-ct0s95`, à partir de la version 0.36.0.
> Il casse volontairement l'empreinte physique, le corpus de compatibilité et une partie des tests (voir « Ce qui casse »).
> Le but est de **voir et sentir** la direction, pas de livrer une version.
>
> **Deuxième étape** : les pièces qui manquaient encore et trois circuits originaux : [PROTOTYPE-ELAN-PIECES.md](PROTOTYPE-ELAN-PIECES.md).

Ce prototype rapproche le jeu du jeu de référence dont il s'inspire, sans en reprendre le code, les modèles, les circuits ni les réglages chiffrés. Toutes les valeurs ci-dessous sont celles de Trackigami.

Quatre chantiers :

1. un **monde plus serré** : case, route et niveau plus petits, donc une voiture qui paraît plus grande ;
2. une **physique d'élan** : accélération plus franche, vitesse de pointe beaucoup plus haute, moins de freinage moteur, gravité plus douce, réceptions moins punitives ;
3. une **caméra basse et proche**, avec un effet de vitesse plus fort ;
4. une nouvelle famille de pièces, les **pentes de terrain** : de grandes zones en pente que l'on assemble comme des plaques, avec pieds, hauts et coins de pente.

Rien n'a bougé dans les revêtements, les mécanismes, les décors, les modes ni le reste des fonctionnalités.

---

## 1. Ce qu'on voit en jouant

### Piste de démo « Colline d'élan »

Une piste construite pour le prototype : 183 pièces, dont 86 pentes de terrain, décor Archipel, thème Herbe sur les pentes.

- **Départ** : quatre cases de ligne droite, puis une **zone de 7 cases de large** ;
- **Montée** : une rampe de 8 niveaux (38 m) sur 5 cases (pied de pente, trois pentes, haut de pente) ;
- **Plateau** de 5 cases : la voiture s'envole au sommet de la rampe et le survole ;
- **Descente** : une pente placée là où la voiture retombe, pour une réception dans le sens de la pente ;
- **Deux collines en pyramide** (pentes douces et coins extérieurs) de part et d'autre de la ligne ;
- trois lignes droites, puis l'**arrivée**.

Le code de la piste est dans [`prototype-elan/colline-elan.txt`](prototype-elan/colline-elan.txt) : il se colle dans « Importer un circuit » (menu, ou Fichier dans l'éditeur) de la branche.

Course mesurée en Node, plein gaz et sans braquer :

| temps | vitesse | ce qui se passe |
|---|---|---|
| 0 → 4 s | 0 → 219 km/h | ligne droite et zone plate |
| 4 → 5,5 s | 219 → 247 km/h | **la voiture monte la rampe de 22° en accélérant encore** |
| 5,5 → 8,6 s | 247 → 228 → 238 km/h | envol au sommet, 3 s de vol au-dessus du plateau |
| 8,65 s | 238 km/h | réception douce sur la pente (vitesse normale 5,9 m/s, perte nulle) |
| 8,6 → 12,5 s | 238 → 378 km/h | descente puis long plat |
| **12,52 s** | | **arrivée** |

Avant le recalage de la descente, la voiture retombait à plat au pied de la colline et perdait 56 km/h d'un coup. Une vraie piste « à la manière de » doit donc **placer la pente de réception sous la trajectoire**. C'est le savoir-faire de l'éditeur avec ce genre de terrain.

| | |
|---|---|
| ![Départ](prototype-elan/demo-0-depart.jpg) **Départ** : la colline se voit au loin | ![Élan](prototype-elan/demo-1-elan.jpg) **Élan** : 174 km/h après 3 s |
| ![Rampe](prototype-elan/demo-2-rampe.jpg) **La rampe** : on grimpe à 233 km/h | ![Envol](prototype-elan/demo-3-envol.jpg) **Envol** au sommet |
| ![Vol](prototype-elan/demo-4-vol.jpg) **Au-dessus du plateau** (le quadrillage des plaques) | ![Atterrissage](prototype-elan/demo-5-atterrissage.jpg) **Retour sur la pente**, sans perte |
| ![Collines](prototype-elan/demo-6-collines.jpg) **Les deux collines** de part et d'autre, 324 km/h | ![Sortie](prototype-elan/demo-7-sortie.jpg) **Sortie** à 365 km/h |

![Arrivée](prototype-elan/demo-8-arrivee.jpg)

### Dans l'éditeur

La famille « Pente de terrain » apparaît dans la section **Zones** de la palette, à côté des plaques. On la trouve aussi par la recherche (« pente ») :

| | |
|---|---|
| ![Éditeur](prototype-elan/editeur-0.jpg) La démo vue de l'éditeur : les pentes en herbe, les plaques en gris | ![Palette](prototype-elan/editeur-2-palette.jpg) Les 10 pièces de terrain dans la palette |

### Circuits de carrière (même course du bot, avant et après)

Chaque planche montre **la même seconde** (3 s, 8 s, 14 s) du **même circuit**, pilote automatique au rythme or, rejouée dans le Replay Theater. On y voit la caméra plus basse et plus proche, la route plus étroite pour la voiture, et le circuit qui défile plus vite.

| Premiers Éclats | Tremplins du Crépuscule |
|---|---|
| ![Éclats](prototype-elan/carriere-eclats.jpg) | ![Tremplins](prototype-elan/carriere-tremplins.jpg) |

| Lagon Turquoise | Néons Express |
|---|---|
| ![Lagon](prototype-elan/carriere-lagon.jpg) | ![Néons](prototype-elan/carriere-neons.jpg) |

| Braises | Glacier |
|---|---|
| ![Braises](prototype-elan/carriere-braises.jpg) | ![Glacier](prototype-elan/carriere-glacier.jpg) |

---

## 2. Les changements, un par un

### 2.1 Échelle du monde (`js/constants.js`, `js/pieces.js`)

| | 0.36.0 | prototype |
|---|---|---|
| Case (`CELL`) | 32 m | **24 m** |
| Niveau (`LEVEL_H`) | 6,4 m | **4,8 m** |
| Route normale (`ROAD_W`) | 24 m | **16 m** |
| Demi-largeurs propres aux pièces (`hw`) | telles quelles | **× 2/3** (en proportion de la route) |
| Voiture | inchangée | inchangée |

Pourquoi : dans le jeu de référence, la voiture est **plus grande par rapport à la route**. Une route de 24 m pour une voiture de deux mètres laisse énormément de marge : on ne « sent » pas la trajectoire. À 16 m, il faut viser, et la vitesse se perçoit mieux.

Le rapport case/niveau est gardé (5 pour 1). Toutes les pièces, pentes et rampes gardent donc leurs angles : seul le monde rétrécit.

Les tailles affichées dans l'éditeur (« Normale (24 m) », « Large (56 m) »…) sont des libellés écrits en dur dans `families.js`, pas encore recalculés.

### 2.2 Physique d'élan (`js/constants.js`, `js/physics.js`, `js/physics/specs.js`)

| Réglage (route) | 0.36.0 | prototype |
|---|---|---|
| Gravité | 19 m/s² | **15 m/s²** |
| Poussée moteur (`engineAccel`) | 16 | **19** |
| Vitesse de pointe (`maxSpeed`) | 290 km/h | **620 km/h** (asymptote : on ne l'atteint pas en pratique) |
| Vitesse de pointe avec boost | 340 km/h | **720 km/h** |
| Poussée du boost | 10 | **12** |
| Réception tolérée sans perte (`landOk`) | 0,38 rad | **0,5 rad** |
| Perte max. à la réception (angle / dérapage) | 35 % / 20 % | **15 % / 10 %** |

La loi reste la même (`a = poussée − (poussée / vmax) · v`) : seuls les deux paramètres changent. Comme la vitesse de pointe est loin, le frein moteur (le terme en `v`) devient faible. **La voiture garde son élan** : en roue libre, elle perd deux fois moins de vitesse, et une pente se monte en accélérant encore.

Mesures sur la piste d'essai de `tools/mesures-physique.mjs`, avant et après :

| Mesure | 0.36.0 | prototype |
|---|---|---|
| Vitesse après 1 s | 53 km/h | **65 km/h** |
| après 3 s | 131 km/h | **175 km/h** |
| après 6 s | 202 km/h | **301 km/h** |
| après 12 s | 263 km/h | **455 km/h** |
| Roue libre depuis 150 km/h, après 2 s | 101 km/h | **120 km/h** |
| Freinage 200 → 0 | 0,80 s / 19,8 m | 0,82 s / 20,7 m (inchangé) |
| Rayon de virage à 120 / 200 / 250 km/h | 30 / 70 / 101 m | 30 / 70 / 101 m (inchangé) |
| Réponse du volant (braquage complet atteint) | ≈ 0,15 s | ≈ 0,15 s (inchangé) |

**La maniabilité n'a pas été touchée** : virages, frein, volant, dérapage, contrôle en l'air sont identiques. La comparaison préalable avait montré qu'ils étaient déjà très proches de la référence. Ce qui donnait une impression de voiture « lourde », c'était surtout le frein moteur et la vitesse de pointe basse, et c'est ce qui a changé.

### 2.3 Caméra (`js/race/shared.js`, `js/camrig.js`)

| | 0.36.0 | prototype |
|---|---|---|
| Poursuite : distance / hauteur | 9,5 m / 3,7 m | **6,6 m / 2,3 m** |
| Poursuite : visée devant / au-dessus | 5 m / 1,3 m | 6 m / 0,9 m |
| Poursuite : champ de vision | 66° | 68° |
| Proche : distance / hauteur / champ | 6,2 m / 2,3 m / 70° | **5,0 m / 1,7 m / 72°** |
| Élargissement du champ avec la vitesse | ×0,2, max +14° | **×0,16, max +26°** |
| Recul de la caméra avec la vitesse | ×0,02, max 1,6 m | **×0,012, max 1,2 m** |

La caméra est plus **basse** : on voit la route arriver plutôt que le circuit d'en haut. Elle est aussi plus **proche** : la voiture occupe plus d'écran. Enfin, l'effet de vitesse passe davantage par le **champ de vision** (qui s'ouvre jusqu'à +26°) que par le recul. Comme la vitesse de pointe est plus haute, l'élargissement est plus doux par km/h mais va plus loin.

### 2.4 Pentes de terrain (nouvelle famille)

Dix pièces de zone (une case, posées comme une plaque), en **deux inclinaisons** (1 ou 2 niveaux par case, soit 11° ou 22°) et **cinq formes** :

| Forme | Rôle | Profil |
|---|---|---|
| Pente de terrain | le plan incliné | linéaire |
| Pied de pente | raccord plat → pente, en bas | parabole qui part à plat |
| Haut de pente | raccord pente → plat, en haut | parabole qui arrive à plat |
| Coin extérieur | l'angle saillant d'une colline | `min(u, w)` : deux pentes qui se rejoignent |
| Coin intérieur | l'angle rentrant d'une cuvette | `max(u, w)` |

Pied + pentes + haut donnent une rampe **sans marche**, dont le profil est continu en hauteur et en pente. Les coins permettent les **collines** et les **cuvettes** sur plusieurs cases de large, comme les deux pyramides de la démo. Tous les bords tombent juste sur ceux des plaques et des pentes voisines (marche max. mesurée : 0,4 m, au contact du sol).

Où c'est dans le code :

- `js/pieces.js` :
  - `TERRAIN_IDS` et `terrainH` (hauteur et dérivées de chaque forme) ;
  - la branche `terrain` de `sampleLocal` (hauteur et normale pour la physique).
- `js/trackGeometry.js` : `terrainMesh`, une grille de 6 × 6 en damier, avec côtés, dessous et revêtement.
- `js/families.js` : la famille `terrain` (traits « forme » et « inclinaison »).
- `js/editor/palette.js` : la section Zones.
- `js/editorTools.js` : le vérificateur du circuit relie deux zones si leurs surfaces se touchent au milieu du bord commun. Sans ça, il affichait « Arrivée inaccessible » sur la démo.

Le thème « Herbe » (et les autres thèmes, couleurs, revêtements) s'applique aux pentes comme aux plaques.

---

## 3. Effet sur les 84 circuits officiels

Le pilote automatique (rythme « or ») a refait les 84 circuits avant et après. Trois résultats :

- **70 circuits sur 84 se terminent**, en moyenne **20 % plus vite** (médiane : temps × 0,80) ;
- **14 ne se terminent plus** : canopee, spores, lunaire, banquise, eruption, apesanteur, meduses, engrenages, cadence, rotors, montecharge, ressorts, plateaux, finale. Ce sont les circuits à sauts calibrés, à mécanismes chronométrés ou à plaques mobiles, réglés pour l'ancienne vitesse et l'ancienne taille ;
- 4 circuits finissent mais bien plus lentement (lianes +9 %, garde +57 %, averse +68 %, balade +58 %), avec des retours au checkpoint.

Les **trois obstacles muraux** de vrille, couronne et engrenages (×2) ne trouvent plus leur mur à la nouvelle échelle : ils sont simplement omis (`wallSolid` prévient dans la console au lieu de planter).

Les objectifs et médailles des circuits (« moins de 50,5 s »…) sont devenus trop faciles. Les records, fantômes et classements existants ne correspondent plus à cette physique.

---

## 4. Ce qui casse (attendu pour un prototype)

- **Empreinte physique et corpus de compatibilité** : toute la physique change. `PHYS_VER` n'a **pas** été incrémenté : il faudrait le faire avant toute publication, sinon les anciens records et replays seraient relus avec la nouvelle physique.
- **Tests** : non mis à jour, comme demandé. Échouent notamment ceux de l'empreinte, des mesures physiques, des dimensions et des circuits officiels (temps, médailles, amorces).
- **Circuits officiels** : 14 à reprendre, les autres à re-régler (temps, objectifs, médailles, fantômes).
- **Circuits des joueurs** : ils s'ouvrent, mais à la nouvelle échelle et vitesse. Les sauts longs et les enchaînements serrés peuvent ne plus passer.
- **Libellés de taille** dans l'éditeur (« 24 m », « 56 m », « 12 m ») et quelques commentaires (« case de 32 m ») encore aux anciennes valeurs.
- **Icônes** des pentes de terrain : génériques (un carré) dans la palette (corrigé dans la deuxième étape).
- **Captures** : faites avec un rendu logiciel (sans carte graphique), donc sans ombres et avec un ciel simplifié. En jeu, c'est plus joli.

---

## 5. Si tu veux garder tout ou partie

Les quatre chantiers sont indépendants et peuvent se garder séparément :

| Chantier | Coût pour le garder | Remarque |
|---|---|---|
| Caméra | faible | aucune incidence sur la physique ni les records ; le plus simple à essayer seul |
| Pentes de terrain | moyen | pièces nouvelles : aucun circuit existant ne change ; à faire : icônes, tests, doc de l'éditeur |
| Physique d'élan | élevé | nouveau `PHYS_VER`, empreinte, corpus, re-régler tous les circuits officiels |
| Échelle | très élevé | touche tous les circuits (officiels et joueurs), les décors, le multijoueur (grille de départ) |

Ordre suggéré si l'essai plaît : **caméra** d'abord, puis les **pentes de terrain** (sans changer l'échelle), puis la **physique** en une version dédiée, avec le re-réglage des circuits. L'**échelle** en dernier, et seulement si le reste ne suffit pas à donner la sensation voulue.

---

## 6. Pour l'essayer

```bash
git fetch origin claude/happy-bardeen-ct0s95
```

```bash
git checkout claude/happy-bardeen-ct0s95
```

```bash
npm start
```

Ensuite : « Importer un circuit », coller le contenu de [`prototype-elan/colline-elan.txt`](prototype-elan/colline-elan.txt), puis « Jouer ». Ou lancer n'importe quel circuit de carrière pour sentir la nouvelle physique et la caméra.
