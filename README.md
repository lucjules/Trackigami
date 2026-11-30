# Trackigami

Jeu de course contre-la-montre **low-poly** dans le navigateur, avec éditeur de circuits.
C'est un jeu original : décors, véhicules, pièces, musique et circuits ont été conçus pour ce projet.

Version actuelle : **bêta 0.35.0** · [historique des versions](CHANGELOG.md) · [architecture](docs/ARCHITECTURE.md) · [index des modules](docs/MODULES.md)

## Jouer

Le jeu est un site statique (HTML + modules JavaScript + three.js inclus), sans étape de compilation.

```bash
npm start
```

Puis ouvrir <http://localhost:8080>. N'importe quel serveur statique fonctionne aussi, par exemple `python3 -m http.server`.

Le **wiki du jeu** (`wiki/index.html`, en français) explique tout : pilotage, carrière, les 84 circuits avec leur carte, pièces, revêtements, éditeur, modes en ligne et architecture. On l'ouvre depuis le jeu (bouton **📖 Wiki du jeu** de la barre du bas de l'accueil, ou *Créer › Wiki du jeu*). Il se régénère à partir du code avec `npm run wiki` (ses captures d'écran : `node tools/wiki/shots.mjs`, le jeu étant servi).

Pour le publier avec **GitHub Pages** : *Settings → Pages → Deploy from a branch*, puis choisir la branche et le dossier `/ (root)`.
Le jeu s'**installe comme une application** (bouton d'installation du navigateur) et se joue **hors ligne** une fois chargé.

## Contenu

- **84 circuits** dans 12 décors (*Désert crépuscule*, *Jungle néon*, *Archipel tropical*, *Ville futuriste*, *Nuit polaire*, *Volcan*, *Station orbitale*, *Fonds marins*, *Usine mécanique*, *Ville dans les nuages*, *Canyon de cristal* et l'*Atelier des mécanismes*), en 14 chapitres dont trois bonus (l'Atelier, *Les Éléments* et *Grandes Manœuvres* : pluie, vent, givre, ressorts, portes et interrupteurs, pièces mobiles, relais de véhicules, aiguillage par l'eau),
  rangés **du plus facile au plus dur** en 11 chapitres de carrière (un par décor, 6 circuits chacun), plus un **chapitre bonus, l'Atelier** (6 circuits qui montrent chaque obstacle et chaque pièce mobile, un par un ; il s'ouvre avec 4 médailles dans le premier chapitre). Chaque circuit a un **profil** (Sprint, Speedway, Technique, Rollercoaster, Acrobatique) et une ouverture qui lui est propre ; 2 circuits se courent en plusieurs tours (Caldeira, Grand Anneau).
- **Fiche du circuit (Race Hub)** : choisir un circuit (carrière, défi du jour, mes circuits, communauté, favoris) ouvre sa fiche : **grande carte** zoomable (départ, arrivée, checkpoints, zones, pièces mobiles, obstacles), difficulté, distance, médailles, objectif bonus, **classement** Mondial et Personnel (record, temps intermédiaires, 10 dernières courses), **rivaux en ligne** 👻 à choisir, **replay** de ton record et **★ favoris**. Le bouton **Course rapide** du menu lance en un clic le prochain circuit sans médaille.
- **HUD d'entraînement** (profil de HUD *Entraînement*, Options › Personnalisation ou la puce 🎯 de la fiche) : **écart en direct** contre ton record, le fantôme or ou le record mondial, **mini-secteurs**, vitesse maxi, forces g, courbes gaz / frein / vitesse, **ligne de la référence** et ses **repères de freinage** sur la piste. Profils *Classique*, *Compétitif*, *Entraînement*, *Minimaliste*.
- **Coach** : à l'arrivée, trois conseils localisés et chiffrés face à ton record (ou au fantôme or) — freinage trop tardif ou trop tôt, vitesse trop basse en virage, temps en l'air, trajectoire large, chocs, retours au checkpoint — et le bouton pour revoir ces passages dans le Replay Theater, où ils sont marqués sur la barre de temps.
- **Éditeur** : **morceaux tout faits** (chicane, épingle, slalom, saut, looping, wall-ride : on les colle comme le presse-papiers ; « Prefab » dans la barre de sélection crée les tiens, partageables par un code `SHP1:`) et **ambiance** par circuit (moment de la journée, brume, musique : fenêtre « Circuit » ; sans effet sur la course ni sur les records).
- **Communauté** : onglet **Cette semaine** (circuits où le plus de pilotes différents ont couru), **Circuit de la semaine**, **difficulté estimée** (◆◇) sur chaque carte et à la publication. **Titres** affichés au classement, **exclusifs** du garage qui se méritent (défis du jour, Atelier, Académie) et **collections** à thème (+100 ◆).
- **Partage** : un lien de **défi** (« Partager mon fantôme » › « Copier le lien ») ouvre directement la course contre ton fantôme ; le **replay** s'exporte en **vidéo WebM** (bouton 🎬 de la barre de replay).
- **Académie** : six leçons guidées de deux minutes (conduite, dérapage, mini-turbo en série, réception parfaite, plaque de transformation, obstacles), chacune avec un objectif ; **huit leçons par mécanique** (gravité et inversion, murs et looping, eau et bateau, deltaplane, verre, aimant, obstacles animés, portes logiques), chacune démontrée réussissable et non triviale par les tests, et deux exercices notés de plus (vitesse sur le mur, obstacles animés) ; l'éditeur démarre en **mode guidé** (l'essentiel seulement) pour un nouveau joueur.
- **Mécaniques** : à la **première rencontre** d'une mécanique (36 : revêtements, plaques, obstacles, murs, plafonds, gravité, logique…), une carte « Nouveau » sur la fiche du circuit et un rappel discret en course (une seule fois, jamais sur un message important) ; l'index **Progression › Mécaniques** garde ce qu'on a découvert, et la progression suit le compte (union des appareils).
- **Carrière** : un chapitre s'ouvre avec 4 médailles dans le précédent (l'Atelier bonus : dans le premier) ; chaque circuit a un **objectif bonus** ★ qui reprend ce qu'il enseigne (un vol d'au moins *t* s, une vitesse à atteindre, une section sous un temps, des mini-turbos dans une section, finir en moins de *t* s, réceptions parfaites, anneaux, finir en moto…) et qui rapporte 50 pièces une seule fois.
- **Chapitre d'une traite** : sur un chapitre ouvert, bouton « ⏱ D'une traite » : ses 6 circuits à la suite, au **temps cumulé**, avec un **classement à part** (« recommencer » reprend tout à la manche 1 ; ni record par circuit, ni médaille, ni pièces ; chaque enchaînement est rejoué manche par manche par le serveur). La carrière entière n'est pas proposée (trop longue pour le classement).
- **Copie d'un circuit officiel** : sur la fiche d'un circuit de la carrière, « ✎ Copier dans l'éditeur » ouvre une **copie** dans « Mes circuits » (clé `u-…` propre, mention « Dérivé de … ») ; l'original et son classement ne changent pas. Une copie **non modifiée** ne se publie pas (ce n'est pas ton travail) ; une fois modifiée, si.
- **Mode photo** (Replay Theater, « 📷 Photo ») : caméra libre, toute l'interface masquée, lecture en pause ; Entrée enregistre une image PNG (`trackigami-photo-….png`), Échap revient. Visuel seulement : la course rejouée n'est jamais modifiée.
- **Signature « pliage »** : le circuit se **déplie** pendant le décompte de départ (chaque tronçon se couche en grandissant, du départ vers l'arrivée), les écrans et fenêtres s'ouvrent **en facettes**, et chaque pièce posée dans l'éditeur « s'assoit ». Visuel seulement, coupé par « animations réduites » (réglage ou système).
- **Défi du jour** : un circuit généré à partir de la date, le même pour tout le monde, vérifié par le pilote automatique.
- **Médailles** Bronze / Argent / Or / Cristal, chronos intermédiaires, réapparition au dernier checkpoint.
- **Replays — Replay Theater** : chaque course est enregistrée (commandes seulement, la physique est déterministe) et se revoit à l'identique, de ×0,25 à ×4. Le Theater ajoute une **barre de temps** (aller et venir, secteurs et incidents marqués), jusqu'à **trois courses à comparer** sur la piste (ancien record, fantôme or, record mondial, rivaux), les caméras **libre** et **cinématique** en plus des caméras TV et orbite, et un **panneau d'analyse** (trajectoires sur la carte, vitesses, écarts, secteurs).
- **Fantômes** : ton record, le **fantôme de la prochaine médaille à gagner** (bronze, puis argent, or et cristal : le pilote automatique, réglé pour finir au seuil de chaque médaille ; réglage « toujours l'or » pour garder le fantôme or d'avant) et le fantôme d'un ami, importé par un code `SHG1:` partageable. Cartes de la carrière et défi du jour seulement (il faut une ligne de course : pas sur les circuits de joueurs).

### Pièces

- **Familles complètes** (0.12.0) : treize familles, et chacune a toutes ses combinaisons, sauf celles que la géométrie interdit (grisées, avec leur raison au survol). La **largeur** (étroite 12 m, normale 24 m, large 56 m) se combine avec l'inclinaison de la ligne droite, les raccords de la courbe et les virages : une **route large monte** comme trois pentes à la suite (3×3, en montée 1 elle gagne 3 niveaux), et on peut **tourner** sur une route étroite ou large. Aussi : très grand virage incliné, **virages relevés qui montent ou descendent**, courbe en S de 2 et 4 niveaux, grand S rapide, élargissement étroite → large, transitions de 90° entre orientations inclinées. Tube, looping modulaire, tire-bouchon et bifurcation sont aussi des familles. « Prolonger » insère tout seul les raccords de largeur.
- **Pièces à caractéristiques** (listes déroulantes dans les réglages de la pièce et dans l'Inspecteur) :
  - **Ligne droite** : inclinaison **plat, montée ou descente** de ½, 1, 2 ou 4 niveaux (ce qui remplace Pente, Pente douce et Tremplin) ;
  - **Virage** : rayon serré, grand ou très grand (3×3), plat ou relevé (la route penche vers l'intérieur, on le prend plus vite), et **inclinaison** plat, ½, 1, 2 ou 4 en **montée comme en descente** (un virage qui monte ou qui descend ; le sens ↱ / ↰ compte alors) ;
  - **Courbe** : un raccord de pente qui se courbe. **Début doux** (plat → pente, de plus en plus raide), **fin douce** (pente → plat) ou **en S** (plat → plat, entre deux niveaux), en montée ou en descente, d'inclinaison ½, 1, 2 ou 4 (le S existe en ½ et 1). Un début doux de ½ / 1 / 2 se raccorde **sans aucune cassure** à une ligne droite d'inclinaison 1 / 2 / 4, et la fin douce correspondante la ramène à plat : une colline entière se construit sans à-coup ;
  - **Transition** : fait basculer la route d'une orientation à l'autre (**de** Sol, Mur gauche, Mur droit ou Plafond **vers** une autre), **franche** (1 case) ou **douce** (2×2, deux fois moins de roulis par mètre, la route dans la colonne de gauche comme la vrille). Entre un mur et le plafond la gravité suit la route toute seule ;
  - **Looping** : orientation droite / gauche, taille normale / grande, 1 à 3 boucles (l'empreinte grandit : 2×2, 3×3, 4×4).
- Plateforme, ponts sur plusieurs niveaux.
- **Tubes** : le tube 2×2, et le **tube modulaire** (entrée, autant de sections que voulu, sortie) dans lequel on peut monter sur la paroi, rouler au plafond et **faire des tours complets** en gardant le volant tourné. Les sections acceptent l'accélérateur et la gravité.
- **Loopings** (normal, grand, double), **tire-bouchons** droite et gauche, **montée en L** (courbe, mur vertical, sommet qui fait sauter vers le plateau).
- **Bifurcation / jonction** : deux voies au choix.
- **Anneau turbo** flottant.
- **Options** (réglages de la pièce choisie, sous la bibliothèque) : **Orientation** (*Sol*, *Mur gauche*, *Mur droit*, *Plafond* : une ligne droite ou un virage ordinaire, pente comprise, se pose sur un mur ou au plafond ; la gauche et la droite se lisent dans le sens de la flèche de la pièce ; un mur demande le niveau 2 au moins, il descend de 9 m sous la route ; on y tient à partir de 80 km/h environ, sinon on glisse et on tombe), *sans bordures*, *tunnel*, **checkpoint** (portique, ou anneau aérien sur une ligne droite plate), **thème** visuel (Classique, Herbe, Sable, Roche), **mouvement** (ascenseur, glissière, rotation). On choisit une pièce ET des options : elles se posent ensemble, l'aperçu montre le résultat. Sans pièce choisie, une option s'applique à la pièce cliquée. Les anciennes pièces « Checkpoint » restent lisibles (bouton « Convertir en option » dans l'Inspecteur).
- **Bifurcation** : chaque voie peut avoir son revêtement (voie directe / voie déportée).

### Revêtements et véhicules

- Verglas, accélérateur, rebond, aimant, dérive, ralentisseur, vent latéral, gravité (réglables de faible à fort, la couleur suit), **eau**. Les réglages s'affichent avec des **unités réelles** (km/h, m/s², m, secondes) quand elles existent. *Sable* et *boue* ont été supprimés (les anciens circuits qui en contenaient les lisent avec une route normale).
- **Tapis roulant** réglable de −200 à +200 km/h. **Vent** plus fort (jusqu'à 54 m/s² à pleine force).
- **Verre fragile** : plus de vitesse minimale, mais un compte à rebours (0,3 à 5 s) de contact cumulé sur la dalle ; passé ce temps elle disparaît (sans collision, la voiture tombe) jusqu'au prochain départ, retour au checkpoint compris.
- **Eau** : va aussi sur le Départ (course commencée en bateau) ; la **plaque bateau** est une très légère montée de l'eau vers le sol (pour un bateau elle agit comme de l'eau, pour les autres véhicules comme une route normale).
- **Tunnel** : ses parois et son toit sont physiques, on n'en sort plus par les côtés.
- **Plaques de transformation** (repasser sur la même plaque rend la voiture) :
  - **moto** : démarre plus fort, tourne plus serré, vitesse de pointe un peu plus basse ;
  - **bateau** : indispensable sur l'eau (une voiture y coule), se traîne sur la route ;
  - **deltaplane** : la même voiture avec une aile delta au-dessus ; elle **plane** au-dessus du vide, vire en inclinant l'aile, gaz pour piquer, frein pour cabrer.

### Pilotage

- Physique déterministe (pas fixe de 1/120 s) à modèle « bicyclette » : le volant oriente les roues avant, les pneus font tourner la voiture.
- **Dérapage au frein** (pas de bouton) : freiner en tournant franchement à bonne vitesse fait décrocher l'arrière ; garder le volant prolonge la glisse.
  Une glisse assez longue donne un **mini-turbo** (deux niveaux, étincelles bleues puis orange).
- **En l'air**, le volant ne tourne que les roues ; accélérer fait plonger le nez, freiner le relève. La **réception** est parfaite, correcte ou ratée (perte de vitesse) selon l'assiette.
- **Physique réelle de l'appui** sur les loopings, tubes, virages relevés, murs et routes à l'envers : l'adhérence dépend de la force qui plaque les roues. Trop lent, on décroche.
- Traces de pneus, quatre caméras (poursuite, proche, capot, lointaine), effet de vitesse au-delà de 180 km/h.

### Éditeur

- **Rangement en quatre zones** (0.12.0), un rôle chacune :
  - **en haut, le circuit** : menu *Fichier* (nouveau, ouvrir, importer, partager, enregistrer, enregistrer une copie, aide), le **nom** du circuit (un clic le renomme ; un point orange tant qu'il n'est pas enregistré), *⚙ Circuit*, annuler / rétablir, la pastille des problèmes, *▶ Tester* (sa flèche : depuis la pièce visée) et *🏁 Vérifier et publier* ;
  - **à gauche, les outils** : un rail de six outils (**Pistes**, **Peinture**, **Décors**, **Sélection**, **Inspecter**, **Gomme**) et le panneau de l'outil choisi. Pistes : la bibliothèque par sections (routes, acrobaties, tubes, surfaces, course, morceaux tout faits), une **recherche** (« large montée », « relevé »…), les pièces récentes, et sous la pièce choisie ses **caractéristiques**, son **orientation** (à l'endroit, à l'envers, sur le côté gauche ou droit… ; touche O), ses **options** et *Pivoter / Miroir / Prolonger*. Décors : cinq familles (les **solides**, qui comptent pour la course, à part) et une recherche ;
  - **à droite, la vue** : niveau, ce niveau seul, dessus, recentrer, ras du sol, grille, calques ;
  - **seulement quand on en a besoin** : la barre de la zone sélectionnée, juste au-dessus d'elle, et l'inspecteur.
  Sur téléphone, le panneau de l'outil est un **tiroir** qui se referme après un choix.
- **Fenêtre « Circuit »** (F3) : six onglets, général (nom, description, décor, tours), course, conditions, ambiance, déclencheurs, logique.
- **Travail protégé** : quitter l'éditeur (Échap, *Retour au menu*), ouvrir un autre circuit ou en commencer un nouveau **enregistre** le circuit modifié dans « Mes circuits ». L'historique d'annulation, le presse-papiers et les options choisies survivent à un essai.

- Pose au clic, rotation, miroir, niveaux, revêtements réglables, options, décor, annuler / rétablir, pipette, sauvegarde locale, partage par code ou par lien.
- **Remplir une zone** (interrupteur des outils Pistes et Peinture, ou touche ²/`) : clique une pièce pour remplir toute sa zone connectée (ou une case vide entourée de pièces pour poser la pièce choisie dans toute la zone vide fermée ; la zone est surlignée avant le clic) (même revêtement, ou même type de pièce de même taille). Départ et arrivée jamais modifiés, un seul Ctrl + Z annule tout.
- **Gomme à filtres** : *Tout*, *Décorations uniquement* ou *Pistes uniquement* (sous-menu de la gomme, ou touche X répétée). Le rayon ne touche que les objets du calque choisi.
- **Inspecter** (bouton *Inspecter*, touche `I`) : un clic sélectionne une pièce ou une décoration ; un panneau de propriétés (position, rotation, revêtement, options, taille, couleur, image...) reste lié au circuit dans les deux sens. Des **gizmos 3D** déplacent (flèches) et pivotent (cercles) l'objet directement dans la scène, la caméra reste immobile pendant le geste. Chaque geste ou réglage est un seul pas d'annulation, et l'objet sélectionné revient avec Ctrl + Z / Ctrl + Y.
- **Sélection de zone** (Q) : **glisser dans la zone la déplace** ; copier, couper, coller avec rotation, dupliquer, monter / descendre, une option pour toute la zone, ranger dans un groupe, en faire un prefab, supprimer.
- **Tester depuis la pièce visée** (Maj + T), **vérificateur** (le badge ⚠ de la barre du haut signale extrémités libres, sauts risqués, raccords d'orientation et de largeur, et pièces inaccessibles ; un clic le détaille et fait clignoter les pièces en cause ; F2 lance la vérification complète au pilote automatique), **vue par niveau** (Z), **nombre de tours**, **miniatures** vues de dessus.
- Décorations à placement libre (panneaux, formes, murs, toits, nature, image par URL).
- **Vérification** : il faut finir son circuit pour que le partage donne des médailles (le temps de l'auteur devient le bronze).

### Multijoueur en direct

- *Multijoueur > Salons* : la page **Jouer en ligne** : **partie rapide**, créer une salle, rejoindre avec un **code de 6 caractères** ou un lien, ou choisir un **salon public** ; jusqu'à 8 joueurs. **Course** (départ commun, une manche), **Championnat** (plusieurs circuits à la suite, points par place, classement général) ou **Course libre** (chacun à son rythme, voitures fantômes).
- **Bots** (0.32.0) : jusqu'à 7 pilotes automatiques, du bronze au cristal ; chaque joueur calcule les mêmes (physique déterministe), sans trafic réseau ; chacun a sa ligne, son style et son temps de réaction, et ils se doublent au lieu de se rouler dedans. En Course et en Championnat ils sont sur la grille et on rebondit sur eux ; en Course libre ce sont des fantômes à battre. À l'arrivée d'une Course, on **vote le circuit suivant** et on enchaîne.
- **Salon en pleine page** : réglages de partie (bots, délai après la première arrivée, collisions douces, places, salle fermée, règles), outils de l'hôte (passer la main, exclure), **messages rapides** et journal de la salle. En course : position et **écarts en secondes** ; à l'arrivée : podium et revanche.
- **Boucle asynchrone** : chacun a son chrono et recommence quand il veut (**R après l'arrivée**, sans repasser par le salon) ; on peut arriver en cours de route.
- **Circuits** : intégrés, de la communauté (par ID) ou par code. **Retour au checkpoint : le chrono ne se remet pas à zéro.** Les adversaires lointains s'assombrissent.
- Supabase Realtime ne sert qu'à se trouver et à négocier ; les positions (20 Hz) passent en **WebRTC pair à pair**. Voir `supabase/MULTI.md`.

### Le reste

- **Garage** (purement visuel) : 8 carrosseries, moto routière ou chopper, couleurs, finitions (brillante, mate, métallisée, nacrée), LED, dessins, ornements, ailerons, roues, traînées lumineuses, klaxons (touche H), presets. **Séries de décor** (0.25.0) : une série par décor de la carrière (12), de quatre éléments (une LED, une traînée, des jantes, un dessin) avec palette, deux préréglages et une collection ; 360 ◆ chacune, bien plus que la prime de sa collection : un débouché aux pièces une fois le garage acquis, sans aucun effet sur la course.
- **Pièces (monnaie)** gagnées selon la médaille et les objectifs bonus. **Profil** : un code joueur contient toute la progression.
- **Musique** synthétisée en direct, une ambiance par décor ; sons sans aucun fichier audio.
- **Menu principal** : six catégories — **Jouer** (course rapide, carrière, défi du jour, circuits de la communauté, modes, Académie), **Créer** (éditeur, mes circuits, importer un code), **Multijoueur** (salons, compétition, amis), **Progression** (records et médailles, niveau et licences, statistiques, déblocages), **Profil** (compte et pseudonyme, garage, sauvegardes) et **Paramètres** (audio, graphismes, accessibilité, jeu, interface, commandes). Chacune ouvre un panneau avec « ← Retour » (Échap, ou le bouton retour de la manette, fait de même) ; un écran ouvert depuis un panneau y ramène au retour.
- **Langues** : **français, anglais et espagnol** (~4 100 textes traduits par langue : menus, carrière et ses circuits, éditeur, communauté, multijoueur, Académie… ; l'espagnol, ajouté en 0.29.0, est **à faire relire par un locuteur natif** ; les pages légales restent en français et en anglais : [docs/I18N.md](docs/I18N.md)). La langue suit le navigateur au premier lancement d'un nouvel appareil (un appareil qui a déjà des données reste en français), se change d'un clic sur l'écran d'accueil ou dans Profil › Options › Langue, et se mémorise par appareil. Un texte sans traduction reste en français : jamais d'écran cassé. Pour ajouter une langue : [docs/I18N.md](docs/I18N.md).
- **Personnalisation** : **atelier de voiture** (24 pièces libres, peinture et motifs, dessin 16 × 16, effets, code `SHC1:`), **thèmes d'interface** et **HUD déplaçable**, **caméras à toi**, **ambiance avancée** des circuits (météo, soleil, heure qui défile), **pièces décoratives perso**, **déclencheurs** sur les cases, **règles de partie** en multijoueur, **modes de jeu** à toi (codes `SHM1:`) et **paquets** (`SHX1:`) qui regroupent le tout. Rien de tout cela ne change les performances d'une voiture.
- **Options** : volume des effets et de la musique, qualité graphique (Auto, Ultra, Haute, Moyenne, Basse, Potato), compteur d'images, champ de vision, effet de vitesse, tremblements de caméra, **couleurs adaptées au daltonisme**, taille de l'interface, fantômes.
- **Tutoriel** au premier lancement. Commandes personnalisables (clavier, manette), mobile (boutons, glisser du pouce ou **direction par inclinaison du téléphone**, désactivée par défaut, avec calibrage et zone morte), vibrations.
- **Easter eggs** : à toi de les trouver.

## En ligne (Supabase)

Le jeu marche entièrement hors ligne ; les fonctions en ligne utilisent un projet Supabase  (ordre et vérification de chaque étape : [supabase/MIGRATIONS.md](supabase/MIGRATIONS.md) ; surveillance, sauvegardes et conservation des données : [docs/EXPLOITATION.md](docs/EXPLOITATION.md)) :

1. **Communauté** : `supabase/etape1-communaute.sql` (tables des pilotes et circuits publiés, règles de sécurité).
2. **Classements** : `supabase/etape2-classements.sql` (table des temps, en lecture seule pour le jeu) et la fonction serveur
   `supabase/functions/submit-score/index.ts`. Elle rejoue chaque course (commandes enregistrées, physique déterministe) avec le code
   du jeu publié (inclus dans la fonction) avant d'accepter un temps : un faux temps est refusé.
   Elle doit s'appeler exactement `submit-score`. Supabase refuse les imports depuis un site quelconque : `index.ts` est donc un fichier
   **autonome** généré par `npm run build:function` à partir de `server.ts`, `handler.js` et du code du jeu. Quand la physique change (`PHYS_VER`), regénérer puis redéployer.
   Réglage facultatif de la fonction : la variable `ALLOWED_ORIGIN` (par exemple `https://mon-jeu.example`) restreint les appels depuis un navigateur à ce site.

3. **Description et modification après publication** (bêta 0.9) : `supabase/etape3-description.sql` ajoute la description des
   circuits et la fonction `update_track_meta` (l'auteur peut changer le nom et la description de son circuit publié).
   Sans ce script, le jeu fonctionne, simplement sans description.

4. **Comptes et sauvegarde cloud** : `supabase/etape4-comptes.sql`, puis les réglages décrits dans `supabase/COMPTES.md`.
   Au lancement, le jeu demande un pseudo (aucun nom par défaut) : **Invité** (progression locale) ou **Compte** (pseudo + mot de passe,
   sauvegarde cloud retrouvée sur n'importe quel appareil). Mots de passe hachés (bcrypt + sel) par Supabase Auth, jamais stockés par le jeu.

5. **Durcissement** : `supabase/etape5-securite.sql` (replays des classements privés, plafond de temps par pilote, signalements et parties moins faciles à truquer). À lancer après l'étape 4.

6. **Statistiques anonymes** (facultatif) : `supabase/etape6-telemetrie.sql` crée la table `run_stats` (fermée en lecture) et la fonction `log_runs` (cadence limitée). Le jeu n'envoie rien sans l'accord du joueur ; voir `supabase/TELEMETRIE.md`.
   Sans ce script, le jeu fonctionne, simplement sans statistiques.

7. **Relais TURN du multijoueur** (facultatif) : la fonction serveur `ice` (`supabase/functions/ice/index.ts`, générée par `npm run build:function`) donne STUN + TURN à identifiants à durée limitée ; voir `supabase/MULTI.md`.

8. **Fantômes du haut des classements** : `supabase/etape7-fantomes.sql` (à lancer **avant** de redéployer `submit-score`, mais l'ordre n'est pas bloquant : sans les colonnes, la fonction enregistre le temps sans fantôme).
   La fonction `submit-score` range alors, avec chaque record, le fantôme de la course qu'elle vient de rejouer (positions, jamais les commandes) ; le classement affiche un bouton 👻 pour affronter les dix premiers.
   Les records d'avant l'étape 7 n'ont pas de fantôme : `SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… node tools/backfill-ghosts.mjs` leur en fabrique un (ou leur auteur renvoie son temps).

9. **Découverte et titres** (facultatif) : `supabase/etape8-decouverte.sql` ajoute l'onglet « Cette semaine » et le « Circuit de la semaine » de la communauté (`trending_tracks`, d'après `track_plays`) et les titres affichés au classement (`players.title`, `set_title` à liste blanche). Sans lui, le jeu fonctionne : « Cette semaine » retombe sur « Plus joués », les titres restent locaux.

10. **Classements par secteur** : `supabase/etape9-secteurs.sql` (colonne `scores.splits`, fonction `sector_board`). Puis **redéployer `submit-score`** : elle range alors les temps intermédiaires de chaque record. Les records déjà enregistrés : `SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… node tools/backfill-sectors.mjs` (ou leur auteur renvoie son temps).

11. **Amis et abonnements** : `supabase/etape10-social.sql` (tables `friends` et `follows`, fonctions de demande, de réponse, de classement entre amis et d'abonnement ; une demande n'est visible que des deux intéressés). Les amis sont réservés aux comptes.

12. **Saisons hebdomadaires** : `supabase/etape11-saisons.sql` (saisons, divisions, historique, clôture). Les saisons se closent d'elles-mêmes : le jeu appelle `close_due_seasons()` avant d'afficher une saison. Pour une clôture à l'heure dite, active l'extension **pg_cron** (Supabase › Database › Extensions) puis lance `select cron.schedule('copytrack-saisons', '5 0 * * 1', 'select public.close_due_seasons()');`. Les temps de saison passent par `submit-score` (à redéployer), qui ne les accepte que pendant la semaine de la saison.

13. **Compétition asynchrone** : `supabase/etape12-competition.sql` (duels entre amis classés au **Elo**, tournois privés, historique). Puis **redéployer `submit-score`** : elle vérifie en base qu'un temps de duel ou de tournoi vient d'un participant, avant l'échéance. Les duels échus et les tournois finis se règlent d'eux-mêmes (`settle_due()`, appelée par le jeu) ; pour une clôture à l'heure dite : `select cron.schedule('copytrack-competition', '*/10 * * * *', 'select public.settle_due()');` (pg_cron).

14. **Communauté 2** : `supabase/etape13-communaute.sql` (commentaires, playlists, sélection, circuit au hasard, recommandations, statistiques de circuit calculées depuis `run_stats`, modes publiés). **Modération** : ajouter les comptes modérateurs à la main, avec la clé de service (`insert into public.moderators values ('<uuid du compte>');`) ; un modérateur choisit la Sélection (`pick_track`) et masque ou rétablit un circuit, un commentaire ou un mode (`mod_hide`). Sans modérateur, la Sélection reste vide, et les signalements (3 comptes distincts) masquent déjà commentaires et modes d'eux-mêmes.
15. **Durcissement (phase 4)** : `supabase/etape14-securite.sql` (relançable sans danger, aucune suppression de données) : un pilote ne peut plus modifier la date de création de son profil ni son titre directement ; **limitation des soumissions de scores partagée entre toutes les instances** de la fonction `submit-score` (table `submit_rate`, fonction `submit_rate_check`, réservées à la clé de service) ; plafond global de `log_runs`. Sans cette étape la fonction `submit-score` continue de marcher, avec sa seule limite en mémoire (elle le journalise). **Redéployer les fonctions `submit-score` et `ice`** (`npm run build:function`) : `ice` exige désormais une session Supabase.
16. **Backend sûr (phase 2 backend)** : `supabase/etape15-backend.sql` (relançable sans danger, aucune suppression de données ; **à lancer AVANT** de redéployer les fonctions) : limitation de cadence persistante, partagée et atomique ; plafond de 2 000 temps verrouillé ; écriture atomique du meilleur temps ; circuits de joueurs liés à une empreinte forte ; publication avec temps d'auteur rejoué par le serveur. Puis **redéployer `submit-score` et `ice`**, mettre en ligne le jeu, et seulement ensuite `supabase/etape15b-publication-verifiee.sql`. Ordre, preuves à relever et retour arrière : **`supabase/MIGRATIONS.md`**.
17. **Sécurité (phase 5)** : `supabase/etape17-securite.sql` (relançable, aucune suppression de données, après les étapes 1 à 15, la 16 (`supabase/etape16-durcissement.sql` : retire des droits de table que Supabase accorde par défaut, aucune donnée touchée) étant recommandée avant ; compatible avec le jeu et les fonctions actuels) : un circuit masqué par la modération ne se rétablit plus, les signalements d'invités ne masquent plus seuls, compteurs de parties / aimés / signalements exacts, plafonds contre la saturation du stockage (statistiques anonymes, circuits, fantômes). Ordre, vérifications et retour arrière : `supabase/MIGRATIONS.md` ; bilan, risques restants et réglages Supabase : [docs/AUDIT-PHASE5-SECURITE.md](docs/AUDIT-PHASE5-SECURITE.md).

18. **Maintenance** : `supabase/etape18-maintenance.sql` (suppose les étapes 1 à 17 ; relançable, ne supprime rien en s'appliquant) : `search_path` fixés, index, règles RLS plus économes, et les purges planifiées de ce que la page Confidentialité annonce (`purge_expired`).
19. **Avis des testeurs** : `supabase/etape19-avis.sql` (suppose l'étape 18) : la table des avis envoyés par Paramètres › Donner mon avis.
20. **Droits suivis et règles alignées** : `supabase/etape20-droits-et-regles.sql` (suppose les étapes 1 à 19 ; à lancer **avant** de redéployer `submit-score`).
21. **Code de secours** : `supabase/etape21-recuperation.sql` (suppose les étapes 1 à 20), puis la fonction serveur `account-recovery` (`npm run build:function`, ou le workflow `deploiement.yml`) : récupérer un compte sans courriel. Détail : `supabase/COMPTES.md`.
22. **Modération** : `supabase/etape22-moderation.sql` (suppose les étapes 1 à 21 ; relançable, ne supprime rien en s'appliquant, **à lancer À LA MAIN**, procédure et vérifications dans `supabase/MIGRATIONS.md`) : la file des contenus signalés, masquer / rétablir un circuit ou un commentaire, suspendre / réactiver un compte (publier et commenter seulement), journal des décisions ; chaque fonction `mod_*` refuse d'abord tout non-modérateur. Les modérateurs sont ajoutés à la main (`supabase/COMPTES.md`, « Modérateurs »). Le jeu 0.22.0 fonctionne sans elle (l'écran n'apparaît alors pour personne). Facultatif : redéployer `submit-score` pour que le refus d'un compte suspendu qui publie soit expliqué.
23. **Amorces officielles, rival juste devant, boîte de réception** : `supabase/etape23-amorces.sql` (suppose les étapes 1 à 22 ; relançable, ne supprime rien, **à lancer À LA MAIN**, procédure dans `supabase/MIGRATIONS.md`) : la table `official_runs` (temps et fantômes du pilote automatique par médaille, à part des temps des joueurs : aucune place, aucun point, aucune division ne les voit), `rival_ahead` (le record juste devant un temps, avec son fantôme) et `inbox_summary` (la boîte de réception). Puis **le propriétaire** produit et envoie les amorces : `node tools/seed-officiels.mjs --out amorces.json`, puis `SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… node tools/seed-officiels.mjs --send amorces.json`. Le jeu 0.23.0 fonctionne sans elle (ni amorce ni boîte de réception).
24. **Fiche publique d'un joueur** : `supabase/etape24-fiche-joueur.sql` (suppose les étapes 1 à 23 ; relançable, ne touche aucune table ni aucune donnée, **à lancer À LA MAIN**, procédure dans `supabase/MIGRATIONS.md`) : une seule fonction, `player_card(pid, pv)`, lisible sans session, qui renvoie des **données publiques bornées** (pseudo, titre, nombre d'abonnés, 24 circuits publiés, 120 temps officiels pour les médailles, 10 records notables) et jamais de commandes, de fantôme, d'ami ni de compte. Sans elle, l'écran « Fiche du joueur » dit que le serveur n'est pas à jour. Test : `tools/test-etape24-sql.sh`.

Étapes suivantes (24 étapes numérotées en tout, détail, ordre, preuves et retour arrière : **`supabase/MIGRATIONS.md`** ; chacune se joue à la main dans le SQL Editor, puis `supabase/verify-prod.sql` en prouve l'état) :

- **`etape16-durcissement.sql`** : retire les droits de table accordés par défaut par Supabase (uniquement des `revoke`).
- **`etape18-maintenance.sql`** : `search_path` fixé, un index par clé étrangère, règles RLS réécrites, clés primaires, tables `client_errors`, `maintenance_log`, `scores_archive`, fonctions `log_errors`, `health_report`, `purge_expired`, `archive_old_scores`.
- **`etape19-avis.sql`** : table `feedback` et fonction `submit_feedback` (le formulaire « Donner mon avis »).
- **`etape20-droits-et-regles.sql`** : droit de lecture de la colonne `scores.ghost_veh` (TECH-021) et règles du jeu et de la base alignées (grâce de clôture des saisons…).
- **`etape21-recuperation.sql`** : code de secours pour récupérer un compte sans courriel (tables `recovery_*`), avec la fonction serveur `account-recovery` (`supabase/COMPTES.md`).

Les fonctions serveur sont `submit-score`, `ice` et `account-recovery` (`supabase/functions/`, générées par `npm run build:function`) ; l'ordre de mise en ligne est base, fonctions, site (`docs/DEPLOIEMENT.md`).

Sans les étapes 9 à 13, le jeu fonctionne : les onglets Secteurs, Amis et Saison des classements, l'écran Compétition, les commentaires, playlists et modes publiés disent qu'une étape SQL manque, sans fausses données.

Les scripts sont relançables et testés sur PostgreSQL (`npm run test:sql`).

### Héberger ta propre version

L'URL du projet Supabase, sa clé **publique** et les serveurs réseau du multijoueur (STUN, et un relais TURN pour les réseaux qui bloquent le pair à pair) sont dans `js/config.js`.
Modifie `DEFAULTS` dans `js/config.js` **et** les deux adresses de `connect-src` dans la balise `Content-Security-Policy` d'`index.html` : `https://<projet>.supabase.co` **et** `wss://<projet>.supabase.co` (salons multijoueur ; sans elle, « Créer une salle » échoue toujours). La politique de sécurité du contenu, ajoutée en 0.9.64, n'autorise que le site lui-même et ce projet Supabase ; `tools/test-securite-client.mjs` échoue si les adresses diffèrent.
L'ancien moyen, un `<script>window.COPYTRACK_CONFIG = { … }</script>` placé dans `index.html`, est **bloqué** par cette politique (pas de script en ligne) : n'y recours que si tu retires volontairement la politique.

La clé secrète n'est jamais dans le jeu : seule la fonction serveur l'utilise, côté Supabase. Les identifiants d'un relais TURN, eux, sont lisibles par les joueurs : utilise des identifiants à durée limitée.

## Mettre en ligne une nouvelle version (aide-mémoire)

1. `npm test` doit finir sans erreur (il vérifie aussi que `sw.js`, le préchargement des modules de `index.html` et `docs/MODULES.md` sont à jour) ; `npm run lint` aussi.
2. Après tout changement de circuit, de pièce ou de physique : `npm run sw` (cache hors ligne et préchargement) puis `npm run build:function` (fonction serveur) ; après tout changement de version, de circuit ou de pièce : `npm run wiki` (`tools/test-wiki.mjs` échoue sinon).
   Un changement de physique impose aussi d'incrémenter `PHYS_VER` : la procédure complète est dans [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md#changer-la-physique-la-procédure).
3. **Redéployer la fonction `submit-score`** dans Supabase avec le nouveau `index.ts` (depuis la 0.16.3 : le workflow `.github/workflows/deploiement.yml`, ordre base → fonctions → site, `docs/DEPLOIEMENT.md`) : sans cela, les temps des circuits changés sont refusés en ligne.
4. Les records d'un circuit repartent de zéro dès que son tracé change (la clé de classement contient son empreinte) : rien à nettoyer côté base.
5. Si le temps d'un circuit change volontairement : `node tools/golden.mjs --update`, puis `node tools/medals.mjs --check` pour revoir ses médailles ; si ses médailles ou son tracé changent, les rythmes de ses fantômes de médaille aussi : `node tools/ghost-rythmes.mjs --update` (et `node tools/objectifs.mjs` pour vérifier que son objectif reste réalisable).
6. Publier : fusionner sur `main` (déploiement ordonné tests → fonction → barrière → site : [docs/DEPLOIEMENT.md](docs/DEPLOIEMENT.md) ; sinon, GitHub Pages sert le dossier racine de la branche) ; le numéro de version est dans `js/version.js` et `package.json` (les deux doivent concorder, un test le vérifie).

## Commandes par défaut

| Touche | Action |
| --- | --- |
| ↑ / Z (W) | Accélérer (en l'air : piquer du nez) |
| ↓ / S | Freiner, marche arrière (en l'air : relever le nez) |
| ← → / Q D (A D) | Tourner |
| Frein + volant | Dérapage |
| R | Revenir au dernier checkpoint (chrono remis au temps du checkpoint) |
| T / Entrée | Recommencer le niveau |
| C | Changer de caméra |
| H | Klaxon |
| Échap / P | Pause |

Pendant un replay : Espace pause, ← → vitesse, C caméra (dont TV et orbite), Entrée recommencer, Échap quitter.

### Éditeur

| Touche / souris | Action |
| --- | --- |
| Clic | Poser une pièce (glisser pour en poser plusieurs) |
| Clic droit | Supprimer |
| Clic droit glissé | Tourner la vue |
| Clic molette | Pipette (pièce, rotation et niveau) |
| Molette | Zoom |
| Maj + molette, E / C, Page↑ / Page↓ | Changer de niveau |
| R (Maj + R) | Pivoter (sens inverse) |
| Tab (Maj + Tab) | Pièce suivante (précédente) |
| M | Miroir (looping, tire-bouchon, bifurcation) |
| B | Revêtement suivant |
| Q | Outil Sélection |
| I | Outil Inspecter (Ctrl + D : dupliquer la pièce ou la décoration inspectée) |
| Ctrl + C / X / V / A | Copier / déplacer / coller / tout sélectionner |
| Z | Vue par niveau |
| F2 | Vérifier le circuit |
| N | Accrochage des décorations |
| [ ] ou Alt + molette | Taille de la décoration |
| X / Suppr | Gomme (ou supprimer la sélection) |
| F | Recentrer la vue |
| H | Vue de dessus |
| G | Afficher / masquer la grille |
| T (Maj + T) | Tester le circuit (depuis la pièce visée) |
| F1 ou ? | Liste des raccourcis |
| Ctrl + Z / Ctrl + Y / Ctrl + S | Annuler / rétablir / enregistrer |

## Structure et contribution

```
index.html, css/style.css       interface
manifest.webmanifest, sw.js     application installable, jeu hors ligne (sw.js généré par tools/gen-sw.mjs)
js/                             le jeu : modèle, simulation, rendu, application, en ligne (index : docs/MODULES.md)
supabase/                       scripts SQL, fonction serveur « submit-score », notes comptes et multijoueur
tools/                          tests (npm test), atelier de level design, générateurs de fichiers
docs/                           ARCHITECTURE.md (comment ça s'emboîte), MODULES.md (index généré), fiche d'essai des circuits
wiki/                           le wiki du jeu (index.html généré par npm run wiki, captures dans img/)
```

Lire d'abord [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Avant de proposer un changement :

- `npm run lint` et `npm test` (environ 2 minutes et demie sur 4 cœurs) (toutes les procédures de test : [docs/TESTS.md](docs/TESTS.md)) ; `npm run test:browser` si Playwright et Chromium sont installés ; `npm run test:deno` pour la physique sous Deno (le moteur de la fonction serveur) ;
- le **noyau de simulation** (physique, pièces, circuits, pilote automatique…) n'utilise pas `Math.sin`, `Math.atan2`, `Math.pow`, `**`… mais `js/dmath.js` : sinon la vérification serveur et les replays divergent d'un moteur à l'autre ;
- un changement de physique incrémente `PHYS_VER` (`js/version.js`) ; `tools/phys-fingerprint.mjs` échoue tant que ce n'est pas fait ;
- les fichiers générés (`sw.js`, les trois `supabase/functions/*/index.ts`, `docs/MODULES.md`, `wiki/index.html`, `tools/phys-fingerprint.json`) se régénèrent, ils ne se modifient pas à la main ;
- un nouveau module commence par un commentaire de tête (sa première phrase devient sa ligne de l'index) ; `npm run docs` met l'index à jour.

La CI (`.github/workflows/test.yml`) rejoue tout cela : lint et tests, physique sous Deno, navigateur, SQL.

## Licence, confidentialité, mentions légales

- Code et contenus du jeu : licence MIT ([LICENSE](LICENSE)). Composants tiers (three.js, polices) : [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
- Pages Confidentialité, Mentions légales, Règles de la communauté, Crédits et licences : dans le jeu (barre du bas du menu, Paramètres) et sur
  [legal.html](legal.html), page autonome lisible sans lancer le jeu. Une seule source pour les deux : `js/legal.js` (français et anglais).
- Éditeur et contact : `legal` dans `js/config.js`. Toute nouvelle donnée envoyée au serveur doit être décrite dans `js/legal.js`.
- Le nom affiché du jeu est `GAME_NAME` (`js/version.js`) ; les identifiants techniques (clés de sauvegarde, dépôt, projet Supabase) gardent l'ancien nom.

## Format des circuits (SHW3) et compatibilité

Chaque pièce est sérialisée comme **type concret** (index dans `PIECE_ORDER`, qui ne fait qu'ajouter) + position, niveau, rotation, revêtement,
paramètre et drapeaux : les anciens codes se lisent donc toujours à l'identique. Les **familles** (`js/families.js`) ne sont qu'une couche d'édition :
elles traduisent des caractéristiques (inclinaison, rayon, nombre de boucles…) vers un type concret et inversement.
Les champs de la Phase 2 sont **optionnels** et rangés à part dans `data.e` (une entrée par pièce concernée, par index) :
`cp` checkpoint (1 portique, 2 anneau), `th` thème, `ms` / `ma` vitesse et amplitude du mouvement, `col` couleurs personnalisées, `s2` / `p2` 2e revêtement
d'une bifurcation, `o` orientation (1 mur gauche, 2 mur droit ; le plafond reste le drapeau `v`) ; couleur libre d'une décoration (10e valeur). Le code reste en version 3 tant qu'aucun de ces champs n'est utilisé.
La signature (clé des classements et de la vérification) contient le décor du circuit, les pièces, les décorations, les tours, les règles de course et la logique ; elle ignore le nom, la description, l'auteur, le thème de pièce (`th`), le style de portique (`gs`), les couleurs (`col`), les déclencheurs (`scripts`) et l'ambiance, et reste identique pour tout circuit qui n'utilise rien de nouveau (`Track.signatureText` en donne le détail ; depuis la 0.16.6, obstacles et solides y sont comptés à la précision du code, voir docs/ARCHITECTURE.md).
