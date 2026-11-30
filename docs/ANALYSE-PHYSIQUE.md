# Analyse de la physique : vers une refonte réaliste (préparation de la grosse mise à jour)

But : préparer une refonte complète de la physique, aujourd'hui très arcade, vers un comportement beaucoup plus réaliste. Sont visés les chocs, les roues dans le vide, la direction, la vitesse et la bascule en l'air. **Ce document est une analyse : rien n'est encore modifié dans le jeu.**

**Comment lire les affirmations.** Tout ce qui décrit le jeu actuel vient de la lecture du code (`js/physics.js`, `js/physics/`, `js/simulation.js`, `js/verify.js`) et de ses documents (`docs/LOIS-PHYSIQUE.md`, `docs/ARCHITECTURE.md`, `docs/AUDIT-PHASE2-PHYSIQUE.md`), en version 0.34.0 (`PHYS_VER` 39). Les chiffres de coût sont des ordres de grandeur, à mesurer avant de décider. **Mise à jour 0.35.0** : une première version d'essai existe (V0, `js/physics/real.js`), activable sur la fiche d'un circuit (« 🧪 Physique réaliste »), pour sentir la conduite seulement. Voir la section 7.

---

## 1. En bref

- La physique actuelle est un **point matériel avec un modèle « bicyclette »** (deux essieux, sans roues séparées), réglé à la main pour être lisible et exigeant. Beaucoup de ses lois sont **imposées** plutôt que **calculées** : l'angle de braquage permis suit une formule de la vitesse, la voiture est collée au sol par un seuil, la rotation en l'air est gérée à part, les murs ne font pas tourner. C'est ce qui la rend arcade, et c'est voulu depuis `PHYS_VER` 36.
- Une physique réaliste demande un autre cœur : un **corps rigide en 3D** (masse, inertie, rotation sur les trois axes), **quatre roues** chacune avec sa suspension et son pneu, un **moteur avec couple et boîte**, de l'**aérodynamique**, et des **chocs entre corps rigides** (murs, obstacles, voitures).
- Ce n'est pas qu'une question de formules. Ce projet a des contraintes qui rendent la refonte **énorme** :
  - **déterminisme absolu** : le serveur rejoue chaque record ;
  - **84 circuits officiels** dont les sauts et les loopings sont calés sur la physique actuelle ;
  - médailles, fantômes, pilote automatique (bots, défi du jour, validation des circuits), Académie, circuits de la communauté, multijoueur.
- **Recommandation** : écrire un **nouveau moteur maison**, déterministe, qui vit d'abord **à côté** de l'actuel comme un profil de physique (le jeu en a déjà : Arcade, Classique, Simulation), avec ses propres classements. On ne bascule qu'une fois les circuits, médailles et bots refaits. Phases et décisions : sections 6 à 8.

---

## 2. La physique d'aujourd'hui (fiche technique)

| Élément | Comment c'est fait | Où |
|---|---|---|
| Pas de temps | fixe, 1/120 s, déterministe (uniquement + − × ÷ et √ : `js/dmath.js`) | `js/simulation.js` |
| Corps | un **point** (position, vitesse) + cap (`yaw`), tangage en l'air (`pitch`) ; pas de roulis, pas de tenseur d'inertie | `js/physics.js` |
| Contact avec le sol | **une seule** requête de surface sous le centre (`track.surfaceAt`) ; la voiture est « collée » si la vitesse normale est sous 0,6 m/s (`launch`) et l'écart sous 0,7 m (`snap`) | `_roadContact` |
| Pneus | modèle bicyclette : force latérale = rigidité × angle de dérive, **écrêtée** (`corner` = 500, plafond `latGrip` partagé avant/arrière) ; transfert de charge approché par des coefficients | `_tires` |
| Direction | angle **permis** imposé : min(23,5° ; 22,93 · v^−1,566) ; contre-braquage **automatique** en glisse ; aide de glisse (`driftAssist`) | `_steerAngle`, `_driftAssist` |
| Moteur, freins | poussée **linéaire** a = 16 − (16 / v_max)·v (pas de couple, pas de boîte, pas de traînée quadratique) ; frein 52 + 0,5·v m/s² | `SURF_PHYS`, `_longitudinal` |
| En l'air | trajectoire balistique ; rotation gardée ; **aérofrein** (le frein amortit la rotation) ; pédales et volant agissent un peu (`airLean` ±22°, `airYaw` 26 °/s) ; bascule « nez en bas » au bord par une **formule** (`airTip`) | `_flyAir` |
| Réception | perte de vitesse **forfaitaire** selon l'écart d'angle (`_landing` : jusqu'à 35 % + 20 %) ; pas de suspension | `_landing` |
| Murs | deux **sondes** (avant, arrière) ; choc **inélastique**, frottement de Coulomb μ = 0,7, **aucune rotation** (choix de `PHYS_VER` 36) | `physics/walls.js`, `physics/contact.js` |
| Loopings, murs, tubes | physique dans le **repère de la route** (abscisse, écart latéral), propre aux pièces « ruban » | `physics/ribbon.js` (639 lignes) |
| Véhicules | voiture ; moto, bateau, deltaplane en variantes (modèles « v2 » sous le profil Simulation) | `physics/vehicles/` |
| Profils | Arcade, Classique, Simulation : des **multiplicateurs** des mêmes réglages | `physics/profiles.js` |
| Voitures entre elles | **hors** de la physique : couche de « collisions douces » du multijoueur (capsules, 0.33.0) | `js/net/collide.js` |

Environ 2 300 lignes de physique (`physics.js` 873, `ribbon.js` 639, `walls.js` 297, `obstacles.js` 154, `specs.js` 240, véhicules ~125). Coût mesuré : **~15 µs par pas** pour une voiture pilotée par le pilote automatique (Node, sur la machine d'essai), soit ~0,2 % d'un cœur à 120 pas/s.

---

## 3. Pourquoi elle paraît arcade, point par point

| Ce que vous voulez | Aujourd'hui | Conséquence à l'écran |
|---|---|---|
| **Chocs réalistes** | murs inélastiques **sans rotation**, sans masse ni inertie ; obstacles avec réponses dédiées ; voitures entre elles dans une couche à part | on « glisse » le long d'un mur ; un choc d'angle ne fait pas pivoter ; les chocs entre voitures ne passent pas par la même physique que les murs |
| **Roues dans le vide** | la voiture est **un point** : tant que le centre est au-dessus de la route, elle est entièrement portée | deux roues hors de la route : rien ne se passe ; au bord, c'est tout ou rien, puis une bascule calculée par formule (`airTip`) |
| **Direction** | angle **imposé** par la vitesse, contre-braquage automatique, aide de glisse, pneus très raides | la voiture tourne comme un « rail » : précise, mais sans sous-virage ni survirage émergents ; la glisse est guidée |
| **Vitesse** | poussée linéaire, pas de couple, de régime, de boîte ni de traînée aérodynamique ; freins linéaires | accélération identique sur tous les terrains, sans montée en régime ni changement de rapport ; vitesse maxi « plafond » |
| **Bascule en l'air** | tangage seul (pas de roulis), rotation conservée par une loi dédiée, aérofrein, petite bascule aux pédales | pas de vrai moment cinétique : une voiture qui décolle d'une roue ne part pas en tonneau ; le contrôle en l'air est un pouvoir de jeu |
| **Suspension, poids** | aucune : la voiture est recollée au sol (`snap`), le transfert de charge est un coefficient | pas de tangage au freinage, de roulis en virage, de rebond à la réception ; la réception coûte un pourcentage fixe |

Ces choix sont **cohérents avec les objectifs d'alors**. `docs/LOIS-PHYSIQUE.md` le dit : « une conduite simple à lire et exigeante à maîtriser ». Les 84 circuits, les médailles et l'Académie ont été dessinés pour elle.

---

## 4. À quoi ressemblerait une physique réaliste

### 4.1 Le cœur
1. **Corps rigide 6 degrés de liberté** : position, orientation (quaternion), vitesse, vitesse angulaire, masse (~1 200 kg) et **tenseur d'inertie** (tangage, roulis, lacet différents). Intégration semi-implicite, avec un sous-pas si la suspension est raide (240 à 480 Hz).
2. **Quatre roues** par lancer de rayon (ou de sphère) vers la route : chacune a sa **suspension** (ressort, amortisseur, course, butée) et donc **sa charge**.
   - Roues dans le vide : la roue n'a plus d'appui ni d'adhérence, la voiture **penche** de ce côté et bascule naturellement.
3. **Pneus** : un modèle « brosse » ou Pacejka simplifié, avec des forces longitudinales et latérales **combinées** (cercle de friction), qui **dépendent de la charge** de chaque roue. Le sous-virage, le survirage, le patinage et le blocage **émergent** au lieu d'être programmés. Une **longueur de relaxation** évite les oscillations à basse vitesse.
4. **Transmission** : courbe de couple moteur selon le régime, boîte (automatique au départ), différentiel, freins par roue avec répartition avant/arrière.
5. **Direction** : volant → angle des roues avec géométrie d'Ackermann et vitesse de braquage limitée. L'angle n'est plus imposé par la vitesse : c'est le pneu qui sature.
6. **Aérodynamique** : traînée quadratique (½ ρ Cx S v²) et appui (downforce), qui fixent naturellement la vitesse maxi.
7. **En l'air** : seul le moment cinétique compte. Le « contrôle aérien » actuel devient une **aide optionnelle**, ou disparaît.

### 4.2 Les contacts
- **Une seule règle pour tout** : boîtes orientées (ou capsules) contre la géométrie du circuit, impulsions au point de contact avec **rotation** et frottement. Elle vaut pour les murs, les obstacles, et les voitures entre elles.
- **Revêtements** = coefficients du pneu et du sol (glace μ ≈ 0,1, terre, eau…) plutôt que des comportements dédiés. Les plaques (moto, bateau, gravité) restent des règles de jeu.

### 4.3 Les rubans (loopings, murs, tubes)
C'est la partie la plus délicate. Aujourd'hui, ils ont une physique **à part**, dans le repère de la route. Avec des roues à rayons, il faut que les rayons touchent la **vraie géométrie 3D** de chaque pièce, y compris retournée ou au plafond. Il faut donc une **requête de contact générique** valable pour les 446 types de pièces (dont 116 rubans), ce qui n'existe pas encore. `sampleLocal` sait le faire pour les pièces au sol ; `ribbon.js` passe par son propre repère.

---

## 5. Ce qui rend la refonte énorme ici (les contraintes)

1. **Déterminisme absolu.** Le serveur (`submit-score`, sous Deno) rejoue chaque record pas à pas ; les fantômes, les replays et les bots du multijoueur supposent que toutes les machines calculent **les mêmes nombres** (`js/dmath.js`).
   - Un moteur tiers (Cannon, Ammo, Rapier…) n'offre pas cette garantie par défaut entre navigateurs, Node et Deno.
   - Rapier annonce un mode « déterminisme renforcé » en WebAssembly : **à prouver** sur nos trois environnements avant de s'y fier.
2. **Coût côté serveur.** Rejouer une course de 60 s, c'est 7 200 pas.
   - Quatre roues, un pneu combiné et un sous-pas peuvent multiplier le coût par **5 à 20**.
   - Il faut **mesurer** la limite de temps processeur de la fonction serveur avant de choisir le sous-pas.
3. **`PHYS_VER`.** Changer la physique invalide **tous** les records, replays, fantômes importés, amorces officielles (`official_runs`, une ligne par `PHYS_VER`) et classements. Il faut décider du sort de l'ancienne ère : archive, ou « Classique » gardée jouable à côté.
4. **Les 84 circuits officiels** sont calés sur la physique actuelle :
   - la gravité de 19 m/s² (au lieu de 9,8) règle les sauts ;
   - la vitesse minimale des loopings et des murs ;
   - le décollage aux bosses.

   Avec une physique réaliste, beaucoup de sauts seront trop courts ou trop longs. Or **on ne modifie jamais un circuit officiel** (règle RISK-001 : sa clé hache tout son code). Il faudra donc soit garder des réglages « monde » (gravité de jeu, adhérence) qui les rendent faisables, soit publier une **nouvelle carrière**.
5. **Tout ce qui s'appuie sur le pilote automatique** (`js/autopilot.js`) : les bots, le défi du jour (validé par le pilote), les médailles (`tools/medals.mjs`, `js/ghostPaces.js`), la validation des circuits (`tools/sim.mjs`), les amorces officielles et l'Académie (14 leçons). Piloter une vraie voiture est bien plus difficile : le pilote est à **réécrire**.
6. **Les circuits de la communauté** ont été dessinés pour la physique actuelle ; certains deviendront impossibles. Décision à prendre : les garder dans leur physique d'origine, ou les re-valider.
7. **Le multijoueur** : avec de vrais chocs entre corps rigides, les collisions entre voitures doivent entrer dans la physique. En pair à pair sans arbitre, il faudra une prédiction avec retour en arrière : un prototype mesuré existe, `js/net/rollback.js` et `docs/ROLLBACK.md`. C'est aussi la voie pour des **bots qu'on peut pousser** : un bot simulé par l'hôte, qui recevrait les chocs, au lieu de bots calculés identiques chez chacun.
8. **Les téléphones** : 60 images/s sur mobile, avec jusqu'à 8 voitures à simuler (bots compris).
9. **Les tests** : l'empreinte de 230 scénarios (`tools/phys-fingerprint.mjs`), `test-maniabilite`, `test-sans-aide`, `test-vitesse-et-murs`, les temps de référence (`tools/golden.mjs`) seront tous à refaire.

---

## 6. Trois options

| Option | Principe | Pour | Contre |
|---|---|---|---|
| **A. Réalisme par étapes sur le modèle actuel** | ajouter une par une : 4 sondes de roue (appui partiel au bord), suspension verticale simple, roulis et vraie inertie en l'air, rotation aux chocs, traînée quadratique | risque faible à chaque pas, architecture des rubans gardée | on reste sur un point matériel : le réalisme plafonne ; chaque étape change `PHYS_VER` (records invalidés plusieurs fois) |
| **B. Nouveau moteur maison (corps rigide + 4 roues), en profil à part** | écrit pour nos contraintes (déterministe, `dmath`), d'abord jouable comme **profil « Réaliste »** avec ses propres classements, puis par défaut | contrôle total du déterminisme et du coût ; coexistence sans casser l'existant ; on peut le régler en public | le plus de travail (géométrie de contact générique, nouveau pilote automatique) |
| **C. Moteur tiers (ex. Rapier en WebAssembly)** | déléguer les corps rigides et les collisions | collisions génériques et contrôleur de véhicule déjà écrits | déterminisme Node/Deno/navigateurs à prouver ; maillages de collision de toutes les pièces à générer ; taille du téléchargement ; dépendance difficile à faire évoluer |

**Recommandation : B.** Le projet sait déjà faire coexister des physiques : les profils, la catégorie de record `pm-…` et les modèles v2 des véhicules. La refonte peut donc se faire **sans tout casser d'un coup**, avec des classements propres au profil, et ne devenir la physique par défaut qu'à la fin.

---

## 7. Plan proposé (option B)

| Phase | Contenu | Critère de fin |
|---|---|---|
| **0. Cadrage** | décisions de la section 8 ; **cibles chiffrées** (0-100 km/h, 100-0, accélération latérale, roulis en virage, sauts…) ; banc de mesure dans le laboratoire (`js/analysis/lab.js`, `tools/lab.mjs`) ; mesure du budget processeur du serveur | cibles écrites et validées ; budget connu |
| **1. Contact générique** | requête « rayon / sphère contre le circuit » pour **toutes** les pièces (sol, rubans, à l'envers, pièces mobiles), comparée à `sampleLocal` et `ribbon.js` | mêmes hauteurs et normales que l'existant sur tous les circuits officiels |
| **2. Voiture sur sol plat** | corps rigide, 4 roues, suspension, pneus combinés, transmission, aéro ; déterministe Node, Deno et navigateurs (nouvelle empreinte) | cibles de la phase 0 tenues ; coût mesuré |
| **3. Loopings, murs, tubes** | le nouveau modèle sur les rubans, sans repère dédié | les loopings et murs des circuits officiels se passent à la main |
| **4. Chocs** | murs, obstacles et voitures en corps rigides (impulsions, rotation, frottement) ; le multijoueur passe sur cette règle | chocs crédibles mesurés ; pas d'énergie créée |
| **5. Véhicules et revêtements** | moto, bateau, deltaplane, revêtements, plaques | chaque mécanique de l'Académie fonctionne |
| **6. Pilote automatique** | nouveau pilote pour la physique réaliste : bots, fantômes, validation des circuits, défi du jour | il finit les circuits officiels |
| **7. Contenus** | médailles, rythmes des fantômes, Académie, faisabilité des catégories ; circuits officiels (réglages « monde » ou nouvelle carrière) ; circuits de la communauté | médailles cohérentes ; aucun circuit officiel impossible |
| **8. Mise en service** | profil « Réaliste » public d'abord (classements à part), retours des joueurs, puis bascule par défaut (`PHYS_VER`) ; serveur et déploiement dans l'ordre base → fonction → site | jouable sur téléphone à 60 images/s ; serveur dans son budget |

**V0 d'essai (0.35.0, `js/physics/real.js`)** : un raccourci avant la phase 0, pour juger la sensation tôt. Elle couvre une partie de la phase 2 (corps rigide, 4 roues avec suspension et barres antiroulis, pneus à saturation dans un cercle de friction, moteur limité en puissance, aéro, contact de la caisse) **sans** déterminisme ni calibrage. Murs, rubans, autres véhicules et gravité inversée restent sur l'ancienne physique. Course jamais enregistrée. Les retours sur cette V0 serviront à écrire les cibles de la phase 0.

Ordre de grandeur : les phases 1 à 4 sont le cœur (plusieurs semaines de travail chacune pour 1 et 3). Les phases 6 et 7 sont aussi lourdes que le moteur lui-même, parce que tout le contenu en dépend.

---

## 8. Décisions à prendre avant de commencer

1. **Coexistence ou remplacement** : profil « Réaliste » à côté de la physique actuelle (recommandé), ou remplacement direct ?
2. **Records de l'ère actuelle** : archivés (lecture seule) ou toujours jouables en profil « Classique » ?
3. **Degré de réalisme** : simulation pure, ou « réaliste avec aides » (ABS, antipatinage, stabilité, aide au braquage) comme réglages ? Le jeu a déjà des aides à la conduite (`js/aids.js`) qui pourraient devenir de vraies aides.
4. **Gravité et échelle** : garder la gravité de jeu (19 m/s²) et l'échelle actuelle (cases de 32 m, route de 24 m) pour que les circuits restent faisables, ou passer à 9,8 m/s² avec une nouvelle carrière ?
5. **Contrôle en l'air** : le garder comme aide (les joueurs l'utilisent), ou le supprimer ?
6. **Circuits de la communauté** : figés dans leur physique d'origine, ou re-validés (et retirés s'ils sont impossibles) ?
7. **Moteur maison ou tiers** (section 6) : la recommandation est maison, à confirmer après la mesure du budget serveur.

---

## 9. Ce qu'on peut faire tout de suite sans attendre la refonte

- **Mesurer** le budget processeur de la fonction serveur et le coût d'une voiture à 4 roues dans un prototype isolé (sans toucher au jeu).
- **Écrire les cibles chiffrées** du comportement voulu (section 7, phase 0), avec des vidéos ou des sensations de référence.
- **Inventorier les circuits officiels** dont les sauts et loopings dépendent le plus de la physique actuelle (outil `tools/sim.mjs` et temps de référence `tools/golden.mjs`), pour estimer la phase 7.
