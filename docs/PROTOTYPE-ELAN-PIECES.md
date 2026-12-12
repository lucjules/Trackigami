# Prototype « élan » (2) : les pièces manquantes et trois circuits

> **Suite du prototype « élan »** ([compte rendu](PROTOTYPE-ELAN.md)), sur la même branche `claude/happy-bardeen-ct0s95`. C'est toujours un prototype : il garde le monde plus serré,
> la physique d'élan et la caméra basse de la première étape.

La liste des types de pièces qui manquaient à Trackigami par rapport au jeu de référence avait été dressée à partir des **noms** de ses pièces d'éditeur seulement. Ce document montre ce qui a été ajouté pour **toute la liste**. Il présente aussi trois circuits **originaux**, chacun avec son propre style, construits autour des mêmes gros obstacles : quart de tube, grand saut, mur à gravir, virage sur le mur, grande zone en pente.

Aucun circuit, modèle, code ni réglage chiffré du jeu de référence n'a été repris. Toutes les dimensions sont celles de Trackigami : case de 24 m et niveau de 4,8 m dans ce prototype.

Rien n'a bougé dans les revêtements, les mécanismes, les décors existants ni les modes de jeu.

---

## 1. Les trois circuits

Pour chaque circuit :

- **pilote test** : un pilote par points de passage. Sur un mur, il tient la paroi comme le pilote automatique du jeu. Ses chiffres sont mesurés par la simulation.
- **les captures** : elles viennent du vrai jeu, dans le navigateur, avec ce même pilote branché comme bot de course. Les temps du jeu sont **identiques** à ceux de la simulation (16,35 s, 18,02 s et 13,91 s).
- **le code** : il se réimporte à l'identique. Après import, la course donne le même temps.

### 1.1 Vallée des Alizés (décor Archipel tropical) : rampe, ravin, demi-tube géant

![Plan de la Vallée des Alizés](prototype-elan/pieces/plan-A.png)

Le plan est vu de dessus. La couleur donne l'altitude, le trait blanc la trajectoire et le trait rose le vol.

1. **Départ sur zone** au milieu d'une place.
2. **Grande rampe** de 8 niveaux (38 m) sur 5 cases. Ses flancs sont taillés en diagonale avec les nouvelles demi-pentes.
3. **Plateau**, puis un **ravin** de 4 cases. On s'élance du bout du plateau et on se pose sur une piste de réception placée sous la trajectoire.
4. **Demi-tube géant** sur 15 cases : un fond plat d'une case, deux parois en quart de tube de 4 niveaux (19 m) et des rebords. Deux immeubles de 32 m bouchent le fond l'un après l'autre : on passe sur la paroi de droite, puis sur celle de gauche.
5. **Arrivée large**.

| Envol au sommet de la rampe | Ravin : réception sur la pente |
|---|---|
| ![](prototype-elan/pieces/A-envol.jpg) | ![](prototype-elan/pieces/A-ravin.jpg) |
| **Demi-tube : paroi droite** | **Demi-tube : paroi gauche** |
| ![](prototype-elan/pieces/A-demi-tube-droite.jpg) | ![](prototype-elan/pieces/A-demi-tube-gauche.jpg) |

**Pilote test** :

- arrivée en **16,34 s**, aucun choc ;
- réceptions « ok » : 8,1 m/s de vitesse verticale sur le plateau, 18,4 m/s dans le ravin ;
- vérificateur de l'éditeur : aucune erreur.

### 1.2 Escalade Polaire (décor Nuit polaire) : le Mur de 58 m

![Plan d'Escalade Polaire](prototype-elan/pieces/plan-B.png)

1. **Départ**, puis une **Y longue** (bifurcation sur 3 cases). La voie de gauche est directe. La voie de droite, plus longue, a un booster.
2. Les deux voies se rejoignent, puis un **élargissement décalé** : le bord gauche reste droit, la route s'ouvre vers la droite jusqu'à la largeur du Mur.
3. **Le Mur** : 12 niveaux (58 m) d'une traite, bordé de murets des deux côtés (bordures qui suivent la pente). À pleine vitesse, son sommet catapulte la voiture.
4. **Replat bordé** de 12 cases où l'on se repose, puis l'appel du saut et un **ravin** de 4 cases.
5. Longue **piste de réception** jusqu'au **cirque d'arrivée**, un fond plat encadré de quarts de tube.

| Y longue | Le Mur |
|---|---|
| ![](prototype-elan/pieces/B-y-longue.jpg) | ![](prototype-elan/pieces/B-mur.jpg) |
| **Catapulté au sommet** | **Le ravin, vu depuis le replat** |
| ![](prototype-elan/pieces/B-catapulte.jpg) | ![](prototype-elan/pieces/B-ravin.jpg) |
| **Le cirque d'arrivée** | |
| ![](prototype-elan/pieces/B-cirque.jpg) | |

**Pilote test** :

- arrivée en **18,02 s** par la voie au booster ; le pilote est bridé à 210 km/h dans la Y, et il frotte deux fois en sortie de jonction ;
- arrivée en **16,78 s** par la voie directe, aucun choc ;
- réceptions : 26,7 m/s sur le replat et **5,0 m/s** dans le ravin, une réception presque parfaite dans le sens de la pente.

À régler : pour ce pilote, la voie au booster est plus lente que la voie directe. Pour qu'elle vaille le détour, il faudrait un booster plus tôt ou une voie plus courte.

Le thème des pentes est « Roche ». Il n'y a pas de thème « Neige », et je n'en ai pas ajouté, car les revêtements et thèmes ne devaient pas bouger.

### 1.3 Néon Périphérique (décor Ville futuriste) : virages sur le mur et plongeon

![Plan de Néon Périphérique](prototype-elan/pieces/plan-C.png)

1. **Voie express suspendue** à 14 m, portée par les nouveaux **piliers à bras**.
2. **Premier virage sur le mur** : la route bascule sur le mur gauche, tourne à droite de 90° collée à la paroi, vers 230 à 250 km/h, puis revient au sol. Ensuite, un checkpoint.
3. **Second virage sur le mur**, à gauche cette fois, sur le mur droit, vers 300 à 320 km/h.
4. **Le plongeon** : la voie express s'arrête net. On chute de 14 m en volant environ 5 cases, puis on se pose sur une grande place bordée de murets, à 317 km/h, avec une réception « ok ».
5. **Slalom** entre deux immeubles bas de 24 m posés sur la place, puis l'arrivée.

| 1er virage sur le mur | 2e virage sur le mur |
|---|---|
| ![](prototype-elan/pieces/C-virage-mur-1.jpg) | ![](prototype-elan/pieces/C-virage-mur-2.jpg) |
| **Le plongeon** | **Slalom sur la place** |
| ![](prototype-elan/pieces/C-plongeon.jpg) | ![](prototype-elan/pieces/C-slalom.jpg) |

**Pilote test** :

- arrivée en **13,91 s**, avec un seul frottement contre le muret de la place ;
- vérificateur : aucune erreur, et deux conseils (vitesse minimale sur un mur).

---

## 2. Les pièces ajoutées

| Manque relevé | Ce qui a été fait | Où le trouver dans l'éditeur |
|---|---|---|
| Zone qui se courbe jusqu'à la verticale, avec coins | **Quart de tube** : droit, coin intérieur (cuvette) et coin extérieur (dôme). Il monte de 4 niveaux sur une case, jusqu'à environ 77°. | Surfaces › Quart de tube |
| Murs de bord de zone, y compris sur une pente | Les plaques avaient **déjà** leurs bordures. Les **pentes de terrain** en ont maintenant aussi, et elles **suivent la pente** : choc réel, la voiture reste dans la zone. | Options de la pièce, ou bord par bord dans l'Inspecteur |
| Demi-pentes en diagonale | **8 demi-pentes** : bas ou haut, gauche ou droite, inclinaison 1 ou 2. Ce sont des triangles qui bordent une zone en pente d'un contour à 45°. | Surfaces › Pente de terrain › Forme |
| Départ et arrivée larges ou sur zone | **Départ large** et **Arrivée large** (3 cases, largeur de la route large), **Départ sur zone** et **Arrivée sur zone** (1 case). | Course |
| Élargissement d'un seul côté | **Élargissement décalé** → et ← : un bord reste droit, l'autre s'ouvre. L'élargissement symétrique existait déjà. | Changement de largeur |
| Route sur un mur qui tourne | **Existait déjà** : un Virage ou un Grand virage avec l'orientation « Mur ». La liste de départ était fausse sur ce point. En revanche, le vérificateur signalait à tort une **erreur** quand on prend ce virage à gauche (pièce posée à l'envers). C'est **corrigé**, voir 3.2. | Virage › Orientation |
| Bifurcation en Y longue | **Bifurcation longue** ↱ et ↰ (3 cases). Posée à l'envers, elle fait la jonction. | Bifurcation › Longueur |
| Piliers à embranchements | **Pilier à 2, 3 et 4 bras** : 12 m, avec des bras qui portent la route. Ce sont des solides : la voiture ne les traverse pas. | Décors › Piliers à bras |
| Famille de blocs pleins sur la grille | **Blocs de grille** : bloc, demi-bloc (½ niveau), demi-bloc (½ case), quart de bloc, bloc en pente, bloc en pente raide, **coin de pente extérieur** et **coin de pente intérieur**. Ils font une case sur un niveau et s'empilent ; à l'échelle ×2, ils font 2 cases sur 2 niveaux. | Décors › Blocs de grille, avec l'accrochage « Case » |

Les quarts de tube, les demi-pentes et les pentes de terrain ont maintenant leurs **propres icônes** dans la palette. Avant, elles n'avaient qu'un carré générique.

![Palette : quart de tube, demi-pentes, départs, élargissements, bifurcations](prototype-elan/pieces/palette.png)

### Les blocs de grille, assemblés

Exemple de pyramide à deux étages, avec un bloc au centre, quatre pentes, quatre coins extérieurs et une pente sur le dessus. La voiture la gravit et en redescend sans choc.

| Approche | Redescente |
|---|---|
| ![](prototype-elan/pieces/G-approche.jpg) | ![](prototype-elan/pieces/G-descente.jpg) |

Code de la scène : [`prototype-elan/blocs-de-grille.txt`](prototype-elan/blocs-de-grille.txt).

---

## 3. Détails techniques

### 3.1 Nouvelles pièces de zone (`js/pieces.js`, `js/trackGeometry.js`)

- **Quart de tube** : arc de cercle qui part à plat et monte de 4 niveaux sur une case.
  - Le **coin intérieur** fait tourner ce profil autour du coin bas : on obtient une cuvette.
  - Le **coin extérieur** le fait tourner autour du coin haut : on obtient un dôme.
  - Mesuré entre cases voisines (bol complet, dôme complet), l'écart aux raccords est au plus de **0,04 m**.
- **Demi-pentes** : même profil que la pente, avec une emprise **triangulaire**.
  - Hors du triangle, la voiture n'est pas sur la pièce.
  - Le maillage coupe les cases en deux sur la diagonale, et les bordures suivent le contour.
  - Raccords : 0,008 m.
- **Bordures** sur les pentes et quarts de tube : la sonde des bordures lisait déjà la hauteur de la surface. Les bordures sont dessinées à la même hauteur et suivent la pente.

### 3.2 Correction du vérificateur de continuité (`js/connect.js`, `rollGap`)

Deux bouts **tête-bêche** se rencontrent quand une pièce roulée est posée à l'envers, par exemple un virage sur le mur pris à gauche. Le vérificateur mesurait alors leurs roulis autour de deux sens de marche opposés. Il en concluait « mur gauche contre mur droit », alors que les normales coïncident et que la voiture passe.

Désormais, la tangente de l'un est orientée comme celle de l'autre. Pour un raccord ordinaire (entrée contre sortie), le résultat est **inchangé**.

### 3.3 Blocs de grille (`js/solids.js`, `js/decos.js`, `js/decoData.js`)

- Ce sont des solides comme les blocs pleins existants, mais dimensionnés sur la case et le niveau.
- Deux nouvelles formes de dessus servent aux coins de pente :
  - `cornO` : la hauteur est le minimum des deux pentes, comme le coin extérieur des pentes de terrain ;
  - `cornI` : la hauteur est le maximum des deux pentes.
- Pour ces deux formes, la hauteur, la normale, la pente maximale et le maillage sont calculés dans le même module que les autres solides. Le dessus est donc roulable et les côtés arrêtent la voiture.
- Les nouveaux solides sont ajoutés **à la fin** des listes (`DECO_ORDER`, `SOLIDS`). Les codes de circuit existants restent lisibles.

### 3.4 Départ et arrivée de toute forme (`js/track.js`, `js/editorTools.js`, `js/editor/history.js`)

Le départ du circuit, la validation (« un seul départ, au moins une arrivée ») et la duplication reconnaissent maintenant toute pièce marquée « départ » ou « arrivée ». Ils ne se limitent plus aux seuls identifiants `start` et `finish`.

---

## 4. Vérifications

- **84 circuits officiels**, même course du bot avant et après ces ajouts : **temps identiques au centième** (70 arrivées, 14 échecs, comme avec la première étape du prototype).
- **Codes** des 3 circuits, de la scène de blocs et de la piste « Colline d'élan » de la première étape : ils se décodent et se réencodent **à l'identique**.
- **Vérificateur de l'éditeur** sur les 3 circuits : aucune erreur.
- **Suite de tests** (`npm test`) :
  - mêmes échecs qu'à la première étape du prototype, qui casse volontairement la physique et l'échelle (voir le [premier compte rendu](PROTOTYPE-ELAN.md), « Ce qui casse ») ;
  - parmi eux, quatre tests de continuité viennent de la première étape : la matrice des pièces est à régénérer avec la nouvelle physique ;
  - trois tests figeaient des listes et ont été mis à jour, parce que des entrées s'ajoutent à la suite :
    - la liste des solides, où les nouveaux viennent après les blocs pleins ;
    - les catégories de l'onglet Décors › Solides, qui gagne « Piliers à bras » et « Blocs de grille » ;
    - les pièces uniques, où les nouveaux départs et arrivées s'ajoutent à « départ, arrivée, anneau, vrille » ;
  - bilan : 263 échecs, exactement les mêmes qu'au commit de la première étape, aucun nouveau.
- `sw.js` n'est pas régénéré. C'était déjà le cas à la première étape.

## 5. Limites connues

- À l'entrée du demi-tube de la Vallée des Alizés, le flanc du quart de tube fait une **marche de 2,5 m** contre la plateforme voisine. On ne la voit que si l'on vise le pied de la paroi ; il faudrait un « bout de quart de tube ».
- À haute vitesse, une **crête** (sommet de pente) lance toujours la voiture. C'est voulu pour le Mur, mais il faut y penser en construisant.
- Les blocs de grille sont des **décors** et non des pièces de piste. Ils se posent depuis l'onglet Décors, avec l'accrochage « Case ». Le vérificateur de l'éditeur ne les voit pas.
- La « double » ouverture de route n'a pas de pièce à part : c'est l'élargissement symétrique existant.

---

## 6. Codes à importer

« Importer un circuit », coller le contenu du fichier, puis « Jouer » :

- [`prototype-elan/vallee-des-alizes.txt`](prototype-elan/vallee-des-alizes.txt) : Vallée des Alizés
- [`prototype-elan/escalade-polaire.txt`](prototype-elan/escalade-polaire.txt) : Escalade Polaire
- [`prototype-elan/neon-peripherique.txt`](prototype-elan/neon-peripherique.txt) : Néon Périphérique
- [`prototype-elan/blocs-de-grille.txt`](prototype-elan/blocs-de-grille.txt) : scène de démonstration des blocs de grille

Ces codes utilisent les pièces du prototype : ils ne s'ouvrent que sur cette branche.
