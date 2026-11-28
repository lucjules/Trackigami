# Architecture

Trackigami est un jeu de course contre-la-montre dans le navigateur : un **site statique** (HTML + modules JavaScript, three.js inclus dans `js/vendor/`),
**sans étape de compilation**, plus un petit serveur (Supabase) pour les classements, la communauté, les comptes et les salons multijoueurs.
Ce document explique comment les morceaux s'emboîtent. L'index de tous les fichiers, avec leur rôle, est dans [MODULES.md](MODULES.md) (généré) ; l'historique des
versions dans [../CHANGELOG.md](../CHANGELOG.md).

## Les quatre idées à connaître

1. **La physique est une fonction déterministe des commandes.** Pas fixe de 1/120 s (`DT`), aucune entrée autre que (volant, gaz, frein, retour au checkpoint) à chaque pas.
   Rejouer les commandes redonne exactement la même course : c'est ce qui permet les **replays**, les **fantômes**, et la **vérification des temps par le serveur**
   (il rejoue la course enregistrée avant d'accepter un temps).
2. **Le même code tourne partout.** Le noyau de simulation (voir plus bas) n'a ni rendu ni DOM : il est exécuté par le navigateur (course, fantômes), par la fonction serveur
   sous Deno (vérification) et par Node (outils, tests). Un seul pas de simulation, `Simulation.step`, sert à tous.
3. **Les nombres doivent être identiques d'un moteur JavaScript à l'autre.** ECMAScript laisse chaque moteur approximer `Math.sin`, `Math.atan2`, `Math.exp`, `Math.pow`,
   `Math.hypot`… : leur résultat peut différer au dernier bit, et la moindre différence est amplifiée par les collisions. Le noyau n'utilise donc que `+ − × ÷` et `sqrt`
   (arrondis imposés par IEEE 754) et les fonctions de `js/dmath.js` construites dessus. Voir « Déterminisme » ci-dessous.
4. **`PHYS_VER` lie tout ce qui dépend de la physique** (`js/version.js`) : records, replays, fantômes importés, classements, salons multijoueurs. Il change quand la physique, la
   géométrie des pièces ou les circuits intégrés changent ; un test échoue sinon (`tools/phys-fingerprint.mjs`).

## Les couches

```
index.html ─► js/main.js (App) ─► écrans, course, éditeur, garage ─► rendu (three.js)
                                        │
                                        ▼
        noyau de simulation (sans rendu ni DOM) ◄── js/verify.js ◄── supabase/functions/submit-score (Deno)
        simulation.js · physics.js (+ physics/) · raceLogic.js · autopilot.js · track.js · pieces.js · ribbons.js · dmath.js
```

| Couche | Fichiers | Rôle |
| --- | --- | --- |
| **Modèle** | `constants.js`, `pieces.js`, `track.js` (+ `track/`), `families.js`, `tracks.js`, `themes.js`, `decoData.js`, `career.js` | Pièces, circuit (grille, niveaux, règles de course), codes de partage, circuits intégrés, carrière. Sans rendu. |
| **Simulation** | `simulation.js`, `physics.js` (+ `physics/`), `raceLogic.js`, `autopilot.js`, `obstacles.js`, `solids.js`, `ribbons.js`, `dmath.js`, `replay.js`, `verify.js`, `daily.js` | Une voiture, ses règles, ses réapparitions ; enregistrement et rejeu des commandes ; vérification serveur. **Sans rendu, sans DOM, déterministe.** |
| **Rendu** | `trackGeometry.js`, `trackMesh.js`, `geo.js`, `decos.js`, `decoPack.js`, `scenery.js` (+ `scenery/`), `carModel.js`, `particles.js`, `trail.js`, `skids.js`, `remoteCar.js`, `renderOptions.js` | three.js : maillages du circuit (par tronçons), décors, voitures, effets. |
| **Application** | `main.js` (+ `app/`), `race.js` (+ `race/`), `editor.js` (+ `editor/`), `inspector.js` (+ `inspector/`), `garage.js` (+ `garage/`), `custom.js`, `customCar.js`, `ui.js` (+ `ui/` : composants réutilisables, dont la mini-carte `ui/trackMap.js`), `trackDescriptor.js`, `sim/` (paramètres de simulation additifs : `sim/params.js` ; logique du circuit : `sim/logic.js` ; environnements déterministes — pluie et flaques, givre, rafales, tirés d'une graine et du chrono : `sim/env.js`, leurs effets visuels et sonores : `envFx.js`), `physics/profiles.js` et `physics/vehicles/` (profils Arcade / Simulation et véhicules v2 : moto qui penche, bateau sur la houle, deltaplane dans les ascendances ; en service seulement par les règles `pm` et `vm`), laboratoire de comparaison (`analysis/lab.js`, écran `app/lab.js`), `theater/` (Replay Theater : familles de méthodes de `RaceSession` en mode replay — comparaison, déplacement dans le temps, caméras libre et cinématique, panneau d'analyse), `analysis/` (analyse d'une course : trace rejouée au bit près, référence de parcours, secteurs, écarts, freinages, mesure des exercices de l'Académie ; pur, sans rendu), `skills.js` (Académie 2 : compétences et exercices évalués), `mutations.js` (défi du jour 2 : mutation du jour, une catégorie de record du défi, et séries de jours), `progression.js` (expérience, niveaux, licences, défis de maîtrise ; hors de la fermeture de la physique), `seasons.js` (saisons hebdomadaires : dates et circuits, dans la fermeture de la vérification) ; compétition asynchrone : `app/competition.js` (duels Elo et tournois privés, résultats calculés en base, `supabase/etape12-competition.sql`), communauté 2 : `online/` (`online/community.js`, client de `supabase/etape13-communaute.sql` : commentaires, playlists, sélection, hasard, recommandations, statistiques de circuit depuis `run_stats`, modes publiés classés par leur catégorie de record ; modération par la table `moderators`), `aids.js` (aides à la conduite : elles transforment les commandes avant leur enregistrement, la course va dans la catégorie « assisté »), `a11y.js` (animations réduites), `input.js`, `audio.js`, `music.js`, `quality.js`, `welcome.js`, `i18n.js` (+ `i18n/`) | Orchestration, écrans, éditeur, interface, commandes, son, qualité graphique, **langues** (français source, dictionnaire anglais chargé à la demande, traducteur DOM : voir CHANGELOG 0.9.21). |
| **En ligne** | `config.js`, `online.js`, `account.js`, `cloudsave.js`, `telemetry.js`, `net/` | Supabase (REST, authentification, Realtime), comptes, sauvegarde cloud, statistiques anonymes (avec accord : `supabase/TELEMETRIE.md`), multijoueur WebRTC. |
| **Données locales** | `storage.js`, `profile.js`, `cosmetics.js` | Réglages, records, brouillons, profil (code joueur), catalogue visuel. |

### Familles de méthodes

Les grosses classes (`App`, `EditorSession`, `RaceSession`, `Scenery`, `Inspector`, `Track`, `CarPhysics`) sont découpées en **familles de méthodes** rangées dans un dossier de même nom
(`js/app/multi.js`, `js/editor/tools.js`, `js/physics/ribbon.js`…). Chaque famille est un objet `export const xMethods = { méthode() {…} }` que le fichier de la classe ajoute à son
prototype par `Object.assign(Classe.prototype, …)` : `this` est l'instance, comme dans une méthode ordinaire. Le fichier `shared.js` d'un dossier contient les constantes que
plusieurs familles utilisent. Les déclarations exportées d'un fichier restent dans ce fichier (son interface ne change pas). Ajouter une méthode : l'écrire dans la famille qui lui
correspond ; elle n'a rien à déclarer d'autre.

## Une course, pas à pas

`Simulation` (`js/simulation.js`) enchaîne, à chaque pas de 1/120 s :

1. *(retour demandé : touche R, ou commande « retour » d'un replay)* `rewind()` : le chrono, les checkpoints et le tour reviennent au dernier checkpoint, la voiture y est replacée dans l'**état du point de retour** (voir plus bas) ;
2. `drive(commandes)` : l'horloge de la physique devient le chrono de la course (`CarPhysics.clock` : position des pièces mobiles et des obstacles), puis `CarPhysics.step` (sol, air, rubans, murs, obstacles) ;
3. `score()` : `RaceLogic.update` (checkpoints, tour, arrivée), suivi du hors-piste ; une réapparition automatique est demandée après 0,5 s hors piste ou en cas de noyade (`lost`).
   L'arrivée franchie l'emporte sur une réapparition du même pas.

`RaceSession` (course en direct) sépare 2 et 3 pour intercaler les sons, les particules et la caméra ; `GhostRunner` (fantômes **et** vérification serveur), la validation du défi du jour et les
outils (`tools/sim.mjs`, `tools/lab.mjs`) font `step()` d'un trait. Aucune de ces boucles n'a sa propre copie de l'ordre des opérations.

Les commandes d'un pas sont quantifiées (volant au centième, trois drapeaux : gaz, frein, retour) : c'est tout ce que contient un enregistrement (`InputRecorder`, `SHG1:` pour les fantômes partagés).

**L'état au point de retour** (0.16.4, `PHYS_VER` 39 ; `js/raceLogic.js`, en tête de `startState`). Un point de retour est un seul objet : position, cap, sens de la gravité, véhicule,
gravité, vitesse (absente = à l'arrêt) et l'instantané de la course (`snap` : chrono, checkpoints, tour, logique du circuit). `placeState` est le seul code qui le pose,
pour le départ comme pour un retour ; `CarPhysics.place` remet le reste à zéro et verrouille la plaque de transformation sous la voiture si c'est celle de son véhicule.
Le point de retour initial est l'état de départ complet (`startState` : vitesse de départ comprise), donc un retour avant le premier checkpoint est un « Recommencer ».
Un checkpoint au sol rend la voiture à l'arrêt ; un checkpoint aérien (anneau) rend l'état du dernier sol relevé (position, véhicule, vitesse, chrono de cet instant).
Au retour, le dernier sol devient le point où l'on revient (celui de l'essai abandonné est oublié). Avec le chrono conservé (multijoueur), les règles « temps » de la
logique échues depuis l'instantané sont rejouées au pas suivant (`sim/logic.js : catchUp`). Les deux chemins de pas appellent le même `Simulation.rewind`.

**Fantômes.** Un `GhostRunner` ne dépend pas du joueur : il garde l'historique de ses poses et la course en direct lit la ligne correspondant à *son* chrono. Un retour au checkpoint ou un redémarrage ne rejoue
donc pas le fantôme depuis le départ.

## Déterminisme

Règles pour tout fichier du noyau (la fermeture des imports de `js/verify.js` : `tools/test-determinisme.mjs` la calcule et la contrôle, ESLint aussi) :

- pas de `Math.sin`, `cos`, `tan`, `atan`, `atan2`, `asin`, `acos`, `exp`, `log`, `pow`, `hypot`, `random`… : utiliser `dsin`, `dcos`, `datan2`, `hypot2`… de `js/dmath.js` ;
- pas d'opérateur `**` : écrire `x * x` ;
- pas d'horloge ni de hasard (le défi du jour dérive d'une graine, la date UTC est une entrée) ;
- `abs`, `min`, `max`, `floor`, `round`, `trunc`, `sign`, `sqrt` restent permis : leur résultat est imposé.

`tools/phys-fingerprint.mjs` rejoue 230 scénarios (pilote automatique et commandes pseudo-aléatoires sur les 84 circuits, défis du jour, obstacles, pièces mobiles, bifurcation, revêtements, véhicules, retours au checkpoint, réceptions sur ruban) et
condense l'état exact de la voiture (bits des flottants) en un hachage par scénario, enregistré dans `tools/phys-fingerprint.json`. L'empreinte doit être **identique sous Node, Deno et Chromium** : la CI
la recalcule sous Deno (`deno run -A tools/phys-fingerprint.mjs`) et dans un navigateur (`tools/test-browser.mjs`).

### Paramètres de simulation additifs (`js/sim/`)

Toute nouvelle physique s'ajoute **derrière une donnée du circuit** : à sa valeur par défaut, la course est celle d'avant au bit près et l'empreinte
des scénarios existants ne bouge pas ; `PHYS_VER` reste le même. Chaque nouveauté ajoute **ses propres scénarios** à l'empreinte (`node tools/phys-fingerprint.mjs`
annonce alors des scénarios nouveaux, anciens identiques : `--update` les enregistre). Premier exemple (0.9.31) : adhérence et vent de tout le circuit,
trois lignes de la table `RULES` de `js/track.js` (`grip`, `wind`, `windDir`), lues par `js/sim/params.js` (`paramsOf`) et appliquées dans `physics.js`
et `physics/ribbon.js` seulement quand elles ne sont pas par défaut. Elles entrent dans la signature (donc la clé de classement) dès qu'elles changent.

### Logique du circuit (`js/sim/logic.js`)

Des règles ÉVÉNEMENT → CONDITIONS → ACTIONS (champ `lg` du circuit) exécutées **dans la simulation** (`Simulation.score`, après les règles de course),
donc identiques en course, dans les fantômes, les replays et la vérification serveur. Elles agissent sur les **groupes** (E9) : une pièce cachée n'a plus de
collision, par le même chemin que les dalles de verre brisées (`CarPhysics.excl` : sans logique, c'est l'ensemble du verre lui-même, mêmes calculs qu'avant).
Leur état (groupes cachés, compteurs, déclenchements) fait partie de l'instantané d'un checkpoint (`RaceLogic._snap`, champ `ext`) ; un checkpoint déjà pris
garde l'état d'APRÈS ses règles. En multijoueur le retour garde le chrono : les règles « temps » dont l'heure est passée depuis l'instantané sont rejouées au pas
suivant, une fois chacune, dans l'ordre de leurs heures (l'instantané sait jusqu'où il les a traitées, `tDone` : rien n'est appliqué deux fois). La logique et l'appartenance aux groupes entrent dans la signature. Effets visuels et sonores : une file que seule la course
en direct lit (`RaceSession._logicSync`).

L'éditeur de logique (`js/editor/logicUi.js`, bouton ⚙ ou F6) n'écrit que ce format, par `Track.setLogic` (donc annulable). Chaque règle s'y lit en une
phrase et le circuit y est vérifié sans rouler (`js/logicText.js` : `describeRule`, `checkLogic`, et `scriptsToLogic` qui convertit les déclencheurs
de cases du lot 12). Ces phrases ont leur propre petite table par langue : des modèles aussi généraux que « {e} : {a}. », déposés dans le dictionnaire
de la page, attraperaient d'autres textes (le traducteur DOM essaie chaque modèle sur chaque texte).

### Compatibilité avec ce que les joueurs ont déjà

L'empreinte garde la physique ; le **corpus de compatibilité** (`tools/compat/corpus.json`, figé par `node tools/compat-gen.mjs --update`) garde tout le reste :
les clés de classement des 84 circuits intégrés, des défis du jour passés, des codes de circuit de tous les formats (SHW1, SHW2, SHW3 v3 et v4, lien de partage),
les codes de partage (SHG1, SHC1, SHD1, SHM1, SHX1, SHP1), des courses enregistrées avec leur temps exact (retour au checkpoint compris), d'anciens réglages
et la fusion des sauvegardes. `tools/test-compat.mjs` (`npm test`) relit tout avec le code actuel. Un champ **ajouté** est permis ; un champ perdu, une clé
ou un temps changé fait échouer le test. Ne régénérer le corpus que pour un changement voulu, annoncé dans le CHANGELOG.

### Changer la physique (la procédure)

1. Modifier le code, puis incrémenter `PHYS_VER` dans `js/version.js`.
2. `node tools/phys-fingerprint.mjs --update` (nouvelle empreinte), `node tools/golden.mjs` (les temps de référence des 84 circuits ont-ils bougé ? `--update` si c'est voulu) puis `node tools/medals.mjs --check` (médailles) et `node tools/compat-gen.mjs --update` (les temps du corpus).
3. `npm run build:function` et `npm run sw` (fichiers générés), `npm test`.
4. **Déployer dans l'ordre base → fonction → site** : fusionner sur `main` lance `.github/workflows/deploiement.yml` (tests, déploiement de `ice`, `submit-score` et `account-recovery`, barrière `tools/check-deployed.mjs` : la ligne « empreinte de build identique » prouve que la fonction en ligne est exactement le fichier du dépôt, puis seulement publication du site ; procédure du propriétaire : [DEPLOIEMENT.md](DEPLOIEMENT.md)). Une étape SQL éventuelle se joue AVANT, à la main (`supabase/MIGRATIONS.md`). Sans ce workflow, le serveur rejoue l'ancienne physique et refuse les nouveaux temps. La seule comparaison de `physVer` ne voit pas une correction du serveur qui n'a pas changé la physique : d'où l'empreinte. Fenêtre résiduelle inévitable : les pages déjà ouvertes (ancien code) voient leurs temps refusés jusqu'au rechargement, avec le message « ton jeu n'est plus à jour, recharge la page ». Les records d'avant ne sont plus rejouables (leur `pv` diffère) : ils restent affichés comme temps.

## Données et formats

- **Circuit** : liste de pièces sur une grille (`CELL` = 32 m, niveaux de 6,4 m), plus décorations et règles. Code de partage `SHW3:` + JSON en base 64 ; chaque pièce est un **type concret** (index dans `PIECE_ORDER`, qui ne fait qu'ajouter), `SURFACE_CODES` et `DECO_ORDER`
  suivent la même règle (un test garde leur empreinte). La **signature** d'un circuit (clé des classements, `Track.signatureText`) contient le **décor** du circuit (`this.decor`, en tête du texte), les pièces (type, case, niveau, rotation, revêtement, paramètre et les options qui changent la course : la liste est dans `Track.signatureText` et `tileExtras`), les décorations (obstacles et solides à leur précision de code, décorations visuelles : type, position, échelle), les tours, les règles de course et la logique ; elle **ignore** le nom, la description, l'auteur, le thème de pièce (`th`), le style de portique (`gs`), les couleurs personnalisées (`col`), les déclencheurs visuels et sonores (`scripts`) et l'ambiance. Détails : README, « Format des circuits ».
  **Au pas du code** (0.16.6) : les obstacles et les solides sont hachés au centième de mètre, au millième de radian (ce que `Track.encode` garde et que la physique lit), les pièces d'un groupe de logique repérées par leur type ET leur case (un anneau et la route dessous occupent la même case) ; les décorations purement visuelles, au dixième de mètre, après l'arrondi du code. La signature d'un circuit en mémoire est donc celle de son code relu. **Ancien algorithme gardé** (`Track.legacySignatureText`, figé : ne plus le modifier) : `js/keyAlias.js` retrouve sous la nouvelle clé les records et les dernières courses rangés sous l'ancienne (lecture avec repli, puis copie ; les classements en ligne des anciennes clés restent figés). Les clés `b-` (empreinte du code) et `daily-` (la date) et les clés `u-` des circuits sans obstacle, solide ni groupe de logique ne changent pas : `tools/test-cles.mjs`.
- **Copie d'un circuit officiel** (0.26.0, COMPLETE-019, `js/officialCopy.js`) : la fiche d'un circuit de la carrière ouvre dans l'éditeur une COPIE (« Mes circuits », clé `u-…` propre, description « Dérivé de … »), l'original est intact. **Règle de publication** : une copie non modifiée (même `signatureText` qu'un circuit officiel) est refusée par le jeu et par `verifyPublish` ; modifiée, elle se publie normalement.
- **Clés de classement** : `b-<id>-<empreinte>` (circuit intégré), `daily-AAAA-MM-JJ` (défi du jour), `u-<signature>` (circuit de joueur, dont le code est fourni), `ch-<chapitre>-<empreinte des 6 clés b-…>` (0.24.0, COMPLETE-014 : enchaînement « chapitre d'une traite », `js/chain.js` ; reçu SEULEMENT par l'action `submit-chain`, qui rejoue les 6 manches : `docs/CHAPITRE-D-UNE-TRAITE.md`).
  **Catégories de records** (`js/variants.js`, 0.9.27) : `<clé>~v1.<nom>-<valeur>…` (départ en moto, sans obstacles, gravité…), un classement à part sur le même
  circuit, sans migration de la base. Le module est dans la fermeture de la vérification : le serveur applique exactement la même variante (règles de
  `js/rulesCore.js` sur une copie du circuit) ; une écriture non canonique ou une variante sans effet est refusée. Fiche du circuit : `js/app/raceHub.js`,
  descripteur `js/trackDescriptor.js`.
- **Circuits officiels : on n'ajoute que des circuits, on ne modifie jamais un circuit officiel** (RISK-001, TRANS-12). La clé `b-<id>-<empreinte de encode()>` hache TOUT le code du circuit (script, nom, auteur, décor, obstacles, paramètres) : en modifier un, même son nom, change sa clé, donc rend invisibles chez les joueurs son record, sa médaille, son fantôme, son replay, son verrou de chapitre et son classement en ligne. Les médailles (`def.medals`), l'objectif bonus et `medalsBy` ne font PAS partie de `encode()` : on peut les recaler sans changer la clé.
  Garde-fous : `tools/builtin-keys.json` (fichier doré des clés : les 72 d'avant la 0.17.0 puis les 12 ajoutées, mis à jour par `node tools/builtin-keys.mjs --update`, qui ne fait que des ajouts) et `tools/test-cles-officielles.mjs` (`npm test`) : toute clé qui diffère du fichier fait échouer le test en demandant une entrée d'alias ; un circuit retiré échoue aussi. Si une modification est INÉVITABLE : (1) écrire `'b-<id>-<ancienne>': 'b-<id>-<nouvelle>'` dans `BUILTIN_KEY_ALIASES` (`js/builtinKeys.js`, table vide au départ), (2) `node tools/builtin-keys.mjs --update`, (3) l'annoncer au CHANGELOG. L'alias agit **sur l'appareil seulement** : `storage.getRecord` retrouve le record de l'ancienne clé (médailles, verrous de chapitre, `bt`), et `migrateBuiltinKeys` (au démarrage et après chaque synchronisation du compte) COPIE sous la nouvelle clé les records et leurs catégories `~v1…`, les dernières courses, la médaille, l'objectif bonus et les défis de maîtrise du profil (jamais d'écrasement, aucune suppression, le meilleur `bt` n'est pas perdu). **Ne sont pas migrés** : les classements en ligne (le serveur ne reconnaît que la clé actuelle et refuse l'ancienne : « Version du circuit différente » ; la nouvelle clé commence un classement neuf), les saisons, duels et tournois en cours, les fantômes importés. Depuis la 0.17.0, ajouter un circuit ne change plus le tirage des saisons (pool figé, ci-dessous).
- **Catégories de record et faisabilité** (GAME-006, TRANS-14). La fiche d'un circuit propose les catégories de `HUB_CATEGORIES` (`js/trackDescriptor.js`) dont la variante « change quelque chose ». Le pilote automatique ne les finit pas toutes (mesuré : bateau 3 circuits sur 72, deltaplane 58 sur 72, moto 71 sur 71 ; pluie, profils Arcade et Simulation, sans obstacles et véhicules v2 : tous). `tools/categories-faisables.mjs` (`npm run categories`) roule chaque couple circuit × catégorie à plusieurs vitesses du pilote (240 s de simulation au plus, 2 réapparitions au plus) et écrit `js/categoriesFaisables.js` (données CLIENT, hors de la fermeture de `verify.js`) ; `tools/check-categories.mjs` (`npm test`) refait la mesure et échoue si le fichier n'est pas à jour. La fiche marque « Défi extrême (non finissable par le pilote automatique) » les catégories non finies : **aucune n'est retirée ni rendue non sélectionnable** (un pilote automatique n'est pas un humain). Aucune affirmation sans mesure : un circuit modifié depuis la mesure, le défi du jour et les circuits de joueurs ne sont jamais marqués.
- **Espacement des points de retour** (GAME-007). Une erreur ramène au dernier point de retour (départ, checkpoint, passage de ligne d'un tour). **Règle pour les nouveaux circuits : 30 s au plus entre deux points de retour** (course du pilote automatique), appliquée par `tools/contract.mjs` ; les 26 circuits d'avant la règle qui la dépassent sont des exceptions figées dans `tools/checkpoints-exceptions.json` (leur écart ne peut pas grandir). `node tools/checkpoints-espacement.mjs` mesure ; `--rapport` produit `docs/audit/ESPACEMENT-CHECKPOINTS.md` (où un checkpoint aiderait et ce que cela coûterait). On ne corrige pas ces circuits ici (voir la règle ci-dessus).
- **Chapitres bonus qui ne sont pas un décor (0.17.0)** : un circuit qui porte `chapitre: '<clé>'` (`EXTRA_CHAPTERS`, `js/themes.js`) est rangé dans ce chapitre, APRÈS ceux de `CAREER_ORDER` (les 72 d'avant gardent leur rang, donc leur chapitre et leurs verrous) ; il garde son décor pour la vue. `career.js` : `BONUS` dit quel chapitre l'ouvre (Les Éléments : le chapitre 5 ; Grandes Manœuvres : le chapitre 9). Le constructeur des circuits officiels accepte en plus (`tracks.js : buildBuiltin`) : `obst[].g` (groupe d'une porte), `lgZones` (une pièce du chemin rejoint un groupe : un interrupteur), `lg` (règles, `sim/logic.js`), et `scriptTrack` l'instruction `LJR` / `LJL` (la route reprend dans la colonne voisine : saut de voie par un ressort latéral, que le vérificateur de l'éditeur reconnaît). Le contrat (`tools/contract.mjs : MECA`) vérifie que chaque mécanique déclarée dans `meca` est dans le circuit ; `tools/test-extension.mjs`, qu'elle change la course.
- **Saisons figées (pool explicite, 0.17.0)** : `js/seasons.js` tire les trois circuits d'une saison dans une LISTE d'identifiants (`SEASON_POOLS` : la dernière liste dont `from` ≤ n), et non plus dans `BUILTIN_TRACKS` : ajouter un circuit officiel ne change aucun tirage. Le serveur applique la même règle (`seasons.js` est dans la fermeture de `verify.js`). Liste 1 : les 66 circuits hors Atelier d'avant la 0.17.0, pour les saisons 1 à 15. Liste 2 : la liste 1 puis les 12 circuits des chapitres 13 et 14, **à partir de la saison 16 (lundi 22 février 2027, 00:00 UTC)**, décidée le 25 novembre 2026 (saison 3) : la première saison après les douze qui suivent la saison en cours, et au moins deux semaines après le déploiement **si celui-ci (site et fonction serveur) a lieu au plus tard le 8 février 2027** ; sinon, repousser la bascule (`from`) avant de déployer, puis `node tools/test-saisons-figees.mjs --bascule`. Pour faire entrer d'autres circuits plus tard : AJOUTER une liste `{ from, decided, ids: [...liste précédente, ...nouveaux] }` (jamais réordonner ni retirer), puis `--bascule` (refusé si la bascule tombe dans les douze saisons à venir ; il ne réécrit que les saisons du fichier à partir de la bascule). `tools/test-saisons-figees.mjs` compare le tirage de chaque saison passée, de la saison en cours et des suivantes (jusqu'à la 67) à `tools/saisons-figees.json`, et vérifie la forme des listes et l'éloignement des bascules.
- **Stockage local** : `localStorage`, une portée par identité (`js/storage.js : setScope`). Un **invité** écrit sous `shardway.*` (nom d'origine du projet, conservé pour ne pas perdre les sauvegardes existantes), un **compte** sous `shardwayacct.<id du compte>.*`. Records : `shardway.rec3.<clé>` (invité) ou `shardwayacct.<id du compte>.rec3.<clé>` (compte), avec temps, commandes, `pv`.
- **Sauvegarde cloud** (comptes) : une seule fusion pour la synchronisation, l'import et les deux onglets (`cloudsave.js : mergeSaves`, `mergeProfile` ; pièces additives par appareil : `js/wallet.js`) ; invités : local seulement (un invité qui s'inscrit devient le compte quand le serveur est prêt : `supabase/COMPTES.md`, « Modèle d'identité »).

## Serveur

- **Supabase** : tables, fonctions et règles de sécurité (RLS) dans `supabase/etape1-*.sql` … `etape21-*.sql` (21 étapes numérotées, plus `etape15b-publication-verifiee.sql` et le retour arrière `etape15-retour.sql` ; à lancer dans l'ordre, une fois chacune à la main dans le SQL Editor, relançables ; `supabase/verify-prod.sql` prouve l'état de la base ; testées sur PostgreSQL 16 : `npm run test:sql`), ordre, dépendances et retour arrière dans `supabase/MIGRATIONS.md`, comptes et code de secours dans `supabase/COMPTES.md`, multijoueur dans `supabase/MULTI.md`.
- **Fonctions serveur** (Deno, `supabase/functions/`) : `submit-score` (ci-dessous), `ice` (serveurs STUN/TURN du multijoueur) et `account-recovery` (récupération d'un compte avec son code de secours, `supabase/COMPTES.md`), chacune avec son `server.ts` et son `handler.js`, générées en un fichier autonome par `npm run build:function`.
- **Fonction `submit-score`** (Deno) : `server.ts` branche `handler.js` sur `Deno.serve` ; `handler.js` authentifie le pilote (jeton Supabase), limite la cadence et la taille, **rejoue la course** avec `js/verify.js`
  (même `GhostRunner` que les fantômes) et n'écrit le temps que s'il est confirmé à 0,5 ms. `npm run build:function` regroupe le tout en `supabase/functions/submit-score/index.ts` (un fichier autonome : Supabase
  refuse les imports depuis un site quelconque). La clé secrète n'est jamais dans le jeu. `tools/test-submit-handler.mjs` teste le gestionnaire avec un Supabase simulé.
  Trois actions : `submit` (une course), `publish-track` (publication, temps auteur rejoué) et `submit-chain` (0.24.0 : un enchaînement « chapitre d'une traite », 6 manches rejouées par `verifyChain`, ≤ 1 200 s, commandes ≤ 400 000 caractères en tout, second compteur de cadence « chain », écriture par `submit_best` inchangée ; contrat : `docs/CHAPITRE-D-UNE-TRAITE.md`).
- **Configuration** : `js/config.js` (URL du projet, clé publique, serveurs ICE / TURN du multijoueur), surchargeable par `window.COPYTRACK_CONFIG` sans toucher au code. Variables de `submit-score` : `ALLOWED_ORIGIN` (facultative) ; celles de `ice` (`TURN_KEY_ID` + `TURN_KEY_API_TOKEN`, ou `TURN_URLS` + `TURN_SECRET` ; `STUN_URLS`, `ICE_TTL_S`) sont décrites en tête de `supabase/functions/ice/handler.js`. Un script en ligne `window.COPYTRACK_CONFIG` est bloqué par la politique de sécurité de la page : README, « Héberger ta propre version ».
- **Multijoueur** : Supabase Realtime ne sert qu'à se trouver ; les positions (20 Hz) passent en WebRTC pair à pair (`js/net/`). Trois modes au choix de l'hôte (`net/room.js : MODES`) : en **course libre** les adversaires sont des voitures fantômes sans collision ; en **championnat** (`net/championship.js`, `progress.js`, `collide.js`) le salon enchaîne des manches avec départ commun, points et collisions douces optionnelles ; **course** est un championnat d'une seule manche (protocole, `NET_VER` 5 et limites décrits dans `supabase/MULTI.md`). Les serveurs STUN/TURN viennent de la fonction serveur `ice` (`net/ice.js`), les salons publics de `net/directory.js`. Une coupure ne fait pas sortir de la salle (`net/resume.js`, `RESUME_MS` = 20 s) : place gardée 20 s, reconnexion avec le même identifiant, état complet renvoyé par l'hôte ; chaque joueur prouve son identité de salle par une clé ECDSA P-256 qui ne quitte pas son navigateur (`net/identity.js`) et le rôle d'hôte revient au premier présent de l'ordre d'arrivée (une liaison tombée depuis plus de 6 s ne compte plus, `HOST_GRACE_MS` de `net/room.js`) ; les collisions douces comparent les deux voitures au même instant (`presentState`). Un prototype de rollback (vraies collisions déterministes, `net/rollback.js`, hors interface) a été mesuré : décision et chiffres dans [ROLLBACK.md](ROLLBACK.md).

## Rendu

- Le maillage du circuit est **statique et fusionné par tronçons** de 4 × 4 cases (`TrackView` dans `trackMesh.js`) : une modification ne reconstruit que les tronçons touchés (signature par tronçon, voisins compris car les piliers en dépendent). Pièces mobiles,
  dalles de verre, obstacles, plaques et lampes sont des objets à part, recréés à chaque reconstruction (le maillage garde l'ensemble des dalles brisées de la course et les cache de nouveau à la fin de `rebuild()` : `setBroken`, `setGroupVisible`).
- `trackGeometry.js` construit la forme 3D de chaque pièce dans un `GeoBuilder` (triangles non indexés, couleurs par sommet, ombrage facetté).
- Réglages de rendu partagés (décorations masquées au profil Potato, budget de lumières, daltonisme) : `renderOptions.js`.
- Qualité graphique : `quality.js` (profils, banc d'essai au premier lancement, réduction automatique). Menus limités à 30 images/s.

## Chargement et hors ligne

`index.html` précharge les modules du démarrage (`<link rel="modulepreload">`, bloc généré par `tools/gen-sw.mjs`) ; l'éditeur est chargé à la première ouverture (`import()`). `sw.js` (service worker, généré) met le jeu en cache pour jouer
hors ligne ; il est « réseau d'abord » pour récupérer les mises à jour, et revalide chaque fichier auprès du serveur (`cache: 'no-cache'`) ; son nom de cache est une empreinte du contenu.
`js/boot-guard.js` (script classique, chargé avant `js/main.js`) répare un démarrage raté : si le graphe de modules échoue (un ancien fichier gardé par le cache HTTP à
côté des nouveaux, juste après une mise en ligne), il recharge une fois les fichiers en contournant le cache, sinon il l'affiche avec un bouton « Réessayer » ;
`js/main.js` le désarme (`window.__copytrackBooted`). Test : `tools/test-browser-boot.mjs`.

## Fichiers générés (à ne pas modifier à la main)

| Fichier | Généré par | Vérifié par |
| --- | --- | --- |
| `sw.js`, bloc `modulepreload` de `index.html` | `npm run sw` | `tools/check-generated.mjs` (`npm test`), CI |
| `supabase/functions/submit-score/index.ts`, `ice/index.ts`, `account-recovery/index.ts` | `npm run build:function` ; la dernière ligne de `submit-score` et de `account-recovery` est une **empreinte de build** (SHA-256 du fichier, `tools/build-stamp.mjs`) | CI (`git diff --exit-code`), `tools/test-build-stamp.mjs` ; en ligne : `node tools/check-deployed.mjs` compare l'empreinte annoncée par le GET d'état (`build`) à celle du dépôt |
| `tools/phys-fingerprint.json` | `node tools/phys-fingerprint.mjs --update` | `npm test`, CI (Node, Deno, Chromium) |
| `tools/golden-temps.json` | `node tools/golden.mjs --update` | `tools/test-niveaux.mjs` |
| `tools/saisons-figees.json` | `node tools/test-saisons-figees.mjs --etendre` (ajoute des saisons, ne change jamais un tirage) | `tools/test-saisons-figees.mjs` |
| `docs/audit/ESPACEMENT-CHECKPOINTS.md` | `node tools/checkpoints-espacement.mjs --rapport docs/audit/ESPACEMENT-CHECKPOINTS.md` (rapport daté, non vérifié) | — |
| `js/categoriesFaisables.js` | `npm run categories` (`tools/categories-faisables.mjs`, environ 30 s) | `tools/check-categories.mjs` (`npm test`), `tools/test-categories.mjs` |
| `tools/builtin-keys.json` | `node tools/builtin-keys.mjs --update` (ajouts seulement ; une clé changée exige un alias) | `tools/test-cles-officielles.mjs` (`npm test`) |
| `tools/compat/corpus.json` | `node tools/compat-gen.mjs --update` (changement voulu seulement) | `tools/test-compat.mjs` (`npm test`) |
| `docs/MODULES.md` | `npm run docs` | `tools/check-docs.mjs` (`npm test`) |
| `wiki/index.html` | `npm run wiki` | `tools/test-wiki.mjs` (`npm test`) |
| `docs/FICHE-ESSAI.md` | `node tools/fiche-essai.mjs` | — |

## Tests et outils

- `npm test` : `tools/run-tests.mjs` lance chaque `tools/test-*.mjs` dans son processus, en parallèle (environ 2 minutes et demie sur 4 cœurs : 147 fichiers de test), plus les contrôles (`check-generated`, `check-docs`, `phys-fingerprint`, `audit-pieces`, `sim` : les 84 circuits au pilote automatique).
  Un échec n'arrête pas les autres. Harnais commun : `tools/harness.mjs`.
- Par thème : `test-physics`, `test-vitesse-et-murs`, `test-pentes-murs`, `test-maniabilite` (physique, pentes, murs, plafond, véhicules), `test-familles`, `test-pieces-speciales`, `test-pot-peinture` (modèle de pièces, éditeur), `test-textes-et-style` (textes, CSS), `test-simulation` (pas de simulation, fantômes), `test-dmath` et `test-determinisme` (mathématiques et règles du noyau),
  `test-scale` (échelle, bifurcation), `test-circuit` / `test-registres` (modèle de circuit, ordres de sérialisation), `test-editor` / `test-pick` (éditeur), `test-contrats` (ce que l'inspecteur attend de l'éditeur, l'application de ses sessions, familles de méthodes sans doublon), `test-trackview` / `test-mesh` (maillage), `test-net` (multijoueur),
  `test-account` / `test-records` (comptes, records), `test-submit-handler` (fonction serveur), `test-niveaux` (les 84 circuits : contrat, profils, médailles), `test-extension` (chapitres bonus 13 et 14 : chaque mécanique change la course), `test-compat` (corpus de compatibilité).
- Hors `npm test` : `npm run test:browser` (Chromium via Playwright, ignoré s'il est absent), `npm run test:deno` (même physique sous Deno), `npm run test:sql` (PostgreSQL), `npm run lint` (ESLint).
- Atelier de level design : `tools/lab.mjs` (carte, profil de vitesse, typologie), `tools/contract.mjs`, `tools/medals.mjs`, `tools/golden.mjs`, `tools/difficulte.mjs`, `tools/maniabilite.mjs`.
- **CI** (`.github/workflows/test.yml`) : `test` (lint, tests, fonctions serveur et `sw.js` à jour), `deno` (même physique que Node, plus `test-submit-handler` et `test-ice` sous Deno), `browser` (Playwright, Chromium), `moteurs` (Firefox et WebKit, `tools/test-browser-moteurs.mjs`), `sql` (PostgreSQL 16), et `gate`, verdict unique qui exige les cinq tâches en « success ». Autres workflows : `deploiement.yml` (voir plus bas), `verification-base.yml`, `surveillance.yml`, `sauvegarde.yml` (`docs/EXPLOITATION.md`).

## Limites connues

- La physique et les circuits ont été vérifiés par machine (pilote automatique, 230 scénarios d'empreinte, trois moteurs : Node, Deno, Chromium) mais **la sensation de conduite n'a pas été rejouée à la main** après le passage aux mathématiques déterministes (les temps de référence sont inchangés à 0,02 s). Le protocole des essais avec de vrais joueurs est prêt ([ESSAIS.md](ESSAIS.md), COMPLETE-001) ; aucune donnée d'essai n'est dans le dépôt, et tant qu'un circuit ne porte pas `medalsBy: 'humain'` ses médailles sont celles du pilote automatique.
- Navigateurs testés automatiquement : toute la suite dans Chromium (tâche CI `browser`) ; un parcours court mais complet (accueil, menu, 3D, course, éditeur, anglais, pages légales, aucune erreur) dans **Firefox et WebKit** (tâche CI `moteurs`, `tools/test-browser-moteurs.mjs`, `.github/workflows/test.yml`). Aucun appareil réel (Safari sur iPhone, Firefox sur Android…) ni rendu avec une vraie carte graphique n'a été éprouvé par les tests ; le déterminisme ne dépend plus de la bibliothèque mathématique des moteurs, leur rendu et leurs particularités oui.
- Multijoueur : sans la fonction serveur `ice` (ou si elle est absente, en panne ou sans relais configuré : réponse 501), le jeu n'a que le STUN public de `js/config.js` ; les réseaux qui bloquent le pair à pair (environ 10 à 20 % des paires) exigent alors un relais TURN. La fonction `ice` (`supabase/functions/ice/`, `js/net/ice.js`) fournit STUN + TURN à identifiants de durée limitée, mais le dépôt ne fournit aucun relais : TURN exige un fournisseur configuré dans les variables de la fonction (Cloudflare Realtime TURN, ou coturn auto-hébergé). Rien n'atteste ici qu'un relais soit en service.
- Stockage local : `localStorage` (quelques Mo) ; pas d'IndexedDB.
- Après tout changement de physique, les fonctions serveur doivent être déployées AVANT le site : le workflow `.github/workflows/deploiement.yml` le fait sur `main` (voir « Changer la physique »), mais il exige l'approbation du propriétaire et son secret ; sans lui, la procédure se fait à la main (`DEPLOIEMENT.md`).

## Accueil et écran à onglets (0.9.52)

L'accueil (`index.html`, `#menu`) n'affiche que six tuiles ; chacune ouvre un `.menu-panel` d'actions (`js/app/wiring.js`, `_menuSub`) qui remplace les tuiles (Échap et « ← Retour » les ramènent, `_lastPanel` fait revenir au panneau après un écran). Les entrées `data-action="tab-<onglet>"` ouvrent l'écran `#profile`, un écran à onglets partagé par trois entrées (`js/app/profile.js`, `HUBS` : Profil, Progression, Paramètres) ; `showScreen('<onglet>')` mène directement à un onglet (l'ancien `showScreen('options')` mène aux graphismes). `tools/test-menu.mjs` garde la structure : six tuiles, une action une seule fois, aucun bouton mort, aucun onglet sans panneau, aucun réglage perdu ou en double.

## Physique : règles communes (0.9.61, `PHYS_VER` 35 ; lois de conduite revues en 0.9.65, `PHYS_VER` 36)

Quatre règles valent pour **toutes** les pièces, véhicules et revêtements (détail et mesures : [AUDIT-PHASE2-PHYSIQUE.md](AUDIT-PHASE2-PHYSIQUE.md) ; lois de conduite revues en 0.9.65 : [LOIS-PHYSIQUE.md](LOIS-PHYSIQUE.md)) :
- **Gravité** : `ribbonInverts(tile)` (`js/ribbons.js`) — une pièce-ruban dont l'entrée et la sortie sont de côtés opposés fait suivre la gravité à la route (`physics/ribbon.js`). Le vérificateur de l'éditeur lit la même règle.
- **Contacts** : `js/physics/contact.js` — une réponse à un impact en fonction de la vitesse d'approche normale, partagée par le sol (`walls.js`) et les rubans (`ribbon.js`) ; constantes lues dans `this.k`. Depuis `PHYS_VER` 36 : inélastique, frottement 0,7, sans perte forfaitaire, pivot ni encaissement (`wallE`, `wallHardMax`, `wallSpinMax`, `wallStunMax` à 0).
- **Direction et dérapage** : `physics.js : _steerAngle` (angle PERMIS min(`steerMax`, `steerC`·v^−`steerN`) × `envGrip`, l'adhérence d'ambiance : pluie, givre, adhérence du circuit, modèles v2 ; contre-braquage automatique en glisse), `_driftState` (déclenchement, entretien, mini-turbo livré quand la glisse se referme), `_driftAssist`, `_tires` (adhérence des deux essieux, transfert de charge). `physics/specs.js : steerLimitSpeed` donne au pilote automatique la vitesse où l'angle suffit. **Aucune aide au cap sur les rubans** (routes roulées, loopings, vrilles, tire-bouchons) : depuis `PHYS_VER` 37 la route tourne sous la voiture et il faut braquer pour la suivre (`physics/ribbon.js` : `R.psi -= R.dir * kg * R.vs * dt`, « aucune aide ») ; `headingGuided` n'existe plus, `pieces.js : rolledRibbon` ne sert qu'au pilote automatique.
- **Vol** : `physics.js : _flyAir` — assiette conservée, stabilité aérodynamique faible, alignement partiel sur la pente proche. Depuis `PHYS_VER` 36 : ni volant ni gaz en l'air, le frein est un aérofrein (`airBrake` : amortit la rotation, fige l'assiette) ; le deltaplane garde ses commandes.
- **Moteur** : `physics.js : _longitudinal` — a = poussée − (poussée / v_max)·v (loi mesurée, aussi à vide), frein `brake` + `brakeV`·v.
Banc de mesures : `tools/mesures-physique.mjs` (avant / après sur n'importe quelle copie : `COPYTRACK_ROOT`) ; garde-fous : `tools/test-physique-corrections.mjs`.

## Orientations 3D et rubans roulés (0.9.62)

- `tile.o` (1 à 6) = roulis ψ de la pièce autour de l'axe de la route (±90°, ±45°, ±135°) ; le plafond reste `v`. `pieces.js` : `ORIENTS`, `rollOfO`, `flagAllowed('o')` (géométrique, via `rollFitHook`).
- `ribbons.js : rollWrap` : un ruban roulé est son ruban à plat tourné de ψ autour de l'axe de son entrée ; `loopWithLeads` remplace les voies d'accès au sol d'un looping roulé par des tronçons de ruban ; `ribbonExtent`, `rollFits`, `rollLevels` (empreinte, sortie sur la grille, niveaux réservés).
- `orient.js` (pur) : orientation d'une extrémité, chemin de transitions (`transitionPath`), orientation d'un obstacle posé sur la route ; `extend.js` s'en sert pour le raccordement automatique.
- `obstacles.js` / `physics/obstacles.js` : roulis `rz` (pas de 45°) ; `editorPick.js : rayToRibbon` pour viser une route roulée.
Détail et limites : [AUDIT-PHASE3-CONSTRUCTION-3D.md](AUDIT-PHASE3-CONSTRUCTION-3D.md). La physique n'a pas changé (`PHYS_VER` 35).

## Nouvelles pièces (0.9.68 et suivantes)

- **Chicanes** (`kind: 'sbend'`, `pieces.js : sbendParams / sbendPoint / sbendSample`) : deux arcs de même rayon, opposés et tangents au milieu ; l'écart latéral `d` et son gradient sont EXACTS (distance au bon arc), donc murs, sol, tunnel et revêtements marchent sans cas particulier. Ligne centrale (`ribbons.js`), bandes de route et piliers (`trackGeometry.js`) lisent les mêmes fonctions.
- **Solides** (`solids.js`, pur et déterministe) : décorations « en dur » posées librement (piliers, poutres ; murs et blocs ensuite) faites de pavés, rampes et pyramides dans leur repère. Index par cases de 16 m (`Track.solidIndex`, reconstruit à chaque version du circuit). Trois contacts : les côtés passent par la sonde des bordures (`physics/walls.js : _probeSolids` → même choc inélastique, même frottement, même dégagement qu'une bordure) ; le dessus est un sol (`track/surfaces.js : surfaceAt`, type `road`, sans pièce ni revêtement) ; le dessous arrête une voiture qui saute (`_solidRoof`). Sans solide sur le circuit, aucun calcul n'est ajouté (mêmes résultats au bit près). Position, hauteur et cap d'un solide sont dans la signature ; jamais incliné ni roulé ; toujours affiché, même décorations masquées.
- **Style de portique** (`tile.gs`, option visuelle comme le thème : hors signature) et départ / arrivée / checkpoint sans bordures.
- **Plaques** (0.9.69, `kind: 'area'` comme la plateforme, `pieces.js : plateShape / inPlate / plateEdges / edgeDist / plateOutline / areaCentroid`) : carrées, triangulaires ou en quart de disque ; `sampleLocal` ne porte la voiture que dans la forme. **Bordures** `tile.eb` (un bit par bord, dans la signature) : `physics/walls.js : _probeEdges` (bande de RAIL_W à l'intérieur du bord, même sonde que les bordures de route). La plateforme 1×1 sans bordure garde sa géométrie au bit près.
- **Largeur de route variable** (0.9.70, `p.hw` : demi-largeur à l'entrée et à la sortie ; `pieces.js : roadHalf / widthRemap`) : l'écart latéral `d` est RECALÉ sur le bord réel (|d| − 12 = distance perpendiculaire exacte au bord, en biais compris ; gradient unitaire). Sol, bordures, dalles, checkpoints : sans cas particulier. Rendu : chaque repère de la bande porte `hw` (profil en travers, faces d'extrémité, nappes animées). Les bouts de pièce portent leur demi-largeur (`connect.js : w`) ; le vérificateur signale deux largeurs bout à bout (`continuity.js : width`).
- **Carrefours** (0.9.71, `kind: 'junction'`, `p.arms` ; `pieces.js : junctionRects / junctionSample / JUNCTION_ENDS`) : la chaussée est l'union du carré central et des bras ; hors d'elle, `d` = 12 m + la distance exacte à elle (même idée que la largeur variable) : sol, bordures sur tout le contour, checkpoints sans cas particulier. Un bout par bras (`connect.js : junctionEnds`, l'arrière est l'entrée). Scripts : un carrefour déjà posé est réutilisé au deuxième passage (circuit en 8), le tracé du pilote y est posé droit ou en quart de cercle.
- **Looping modulaire et tube en virage** (0.9.72, rubans, `ribbons.js`) : le sommet (`p.loopTop`) est un demi-cercle vertical de 16 m qui part du mur montant et redescend contre le bord arrière de son empreinte 2×2, une colonne à côté ; il faut braquer pour suivre ce glissement (aucune aide au cap depuis `PHYS_VER` 37, comme sur tout ruban ; `headingGuided` n'existe plus). Montée en L, murs et sommet s'enchaînent par la recherche de ruban voisin habituelle (`physics/ribbon.js : _matchRibbon`). Tube en virage (`p.tubeArc`) : section de tube fermée le long d'un quart de cercle de 48 m.
- **Solides de l'étape 2** (0.9.69) : murs pleins (dont un mur courbe fait de pavés TOURNÉS : une pièce peut avoir son propre repère `f`), blocs, cales et pyramide (dessus en pente : la sonde tolère pente × 2,5 m, comme sur une route en pente).

## Raccords, continuité, caméra (0.9.60, hors noyau de simulation)

Rien ici n'est dans la fermeture de la vérification serveur (`js/verify.js`) : aucun de ces modules ne peut changer un temps, un replay ni `PHYS_VER` (test : `tools/test-camrig.mjs`).

- `js/connect.js` (pur) : extrémités d'une pièce (position, sens sortant, normale de la route), `placementsAfter` / `compatiblePlacement` (la pièce qui se raccorde à une extrémité : position, hauteur, cap, roulis).
- `js/continuity.js` (pur) : `continuityIssues(track)` — raccords de roulis, gravité propagée depuis le départ (depuis la phase 2 toute pièce qui retourne la voiture fait suivre la gravité : plus d'erreur `invert`), raccords manqués de peu, combinaisons mesurées
  par la matrice (`js/pieceFacts.js`, **générée** par `node tools/matrice-pieces.mjs --update` avec `docs/MATRICE-PIECES.md`), conseils. Niveaux `error` / `warn` / `info`. L'éditeur l'affiche (`editor/selection.js : showIssues`).
- `js/extend.js` (pur) : l'outil « Prolonger » (`editor/tools.js : extend`, touche P).
- `js/camrig.js` (pur, visuel) : aides de la caméra de poursuite (anticipation, compensation du retard, pente, visée de réception, sortie de ruban) ; `js/race/camera.js` n'y lit que l'état de la voiture.
- La matrice est un test de non-régression : une évolution de physique ou de géométrie qui change un résultat fait échouer `tools/test-continuite.mjs` jusqu'à `--update` (changement voulu).

## Entrées : l'arbitre (0.16.1, hors noyau de simulation)

Le clavier, la manette et le tactile alimentent **un seul état** (`js/input.js` : `keys`, `pressed`, `padEdges`) que lisent la course, l'éditeur, le garage, les menus et les fenêtres. Pour qu'un geste n'agisse que là où il est destiné, **un contexte est actif à la fois** : `App.inputContext()` (`js/main.js`) le calcule à chaque image et `ui.js` le resynchronise à l'ouverture / la fermeture d'une fenêtre ou d'une superposition ; `Input.setContext()` remet les états à zéro à chaque transition. Le contrat détaillé est en tête de `js/input.js`.

| Contexte | Quand | Prend en compte |
| --- | --- | --- |
| `capture` | une case de liaison attend une touche ou un bouton | la capture seulement (Échap l'annule) |
| `modal` | une fenêtre (`ui.modal`) est ouverte | Échap / « retour » (fermer : Échap ferme aussi la fenêtre quand le focus est dans un champ de texte ou une liste, `js/input.js`, REC-006 ; hors fenêtre, `Input` ne lit **aucune** touche quand le focus est dans un champ), flèches et « valider » à la manette ; **aucune** action de course ni raccourci d'éditeur |
| `overlay` | pause ou arrivée affichée | la course (Échap / P reprend, T / Entrée rejoue à l'arrivée) et la navigation de menu ; « valider » demande un relâchement préalable |
| `race` | course sans superposition | touches, manette et boutons tactiles de course |
| `editor` | éditeur | raccourcis de l'éditeur, dont les raccourcis Ctrl |
| `garage`, `menu` | garage, accueil, listes, profil | navigation de menu ; Échap = clic sur le « ← Retour » visible (`goBack()`) |

Règles à ne pas casser en y touchant :

- **Une transition vide `pressed` et `padEdges`** et remet l'état précédent des boutons de manette sur l'état courant ; « valider » reste verrouillé tant que A n'a pas été relâché (A est aussi « accélérer »). `keys` n'est pas vidé : le pilotage continue.
- **Entrée / Espace sur un contrôle activable** (bouton, lien, carte) activent ce contrôle une fois et ne sont **jamais** une action de jeu. Les autres touches (R, C…) restent lues, y compris depuis un bouton focalisé (barre d'outils de l'éditeur).
- **Une fenêtre ouverte prend les entrées et le focus** : aucune action de course ni raccourci d'éditeur dessous ; en solo, l'ouvrir en course met en pause (jamais en multijoueur).
- **Les boutons tactiles déclenchent des actions** (`input.post`), pas des codes de touche ; les aides qui citent une touche se produisent avec `keyLabel` (`refreshKeyHints`, `hintKey`).
- **Une capture de liaison est annulée** (`cancelCapture`) à tout changement d'écran, d'onglet, de course et à l'ouverture d'une fenêtre.
- **Le format des commandes enregistrées n'est pas concerné** : `input.drive()`, `quantSteer` et `InputRecorder` restent tels quels (replays, fantômes et vérification serveur en dépendent ; test live ↔ rejeu).
- Tests : `tools/test-entrees.mjs` (arbitre, sans navigateur) et les parcours « entrées » de `tools/test-browser.mjs`.

## Cycle de vie d'une session de course (0.16.2, hors noyau de simulation)

Ni `js/main.js`, ni `js/race.js`, ni `js/race/finish.js` ne sont dans la fermeture de `js/verify.js` : rien de ceci ne peut changer un temps, une commande enregistrée ni `PHYS_VER` (contrôle : `tools/test-determinisme.mjs` et le test live ↔ rejeu de `tools/test-browser.mjs`).

- **Un enregistrement toujours fidèle.** On n'écrit jamais un record dont les commandes ne reproduisent pas le temps. Une erreur dans la boucle (`App._loopError`) ramène la voiture au checkpoint par `respawn(true)` (le drapeau de retour est enregistré). Si l'erreur a interrompu un pas (`RaceSession._stepping` resté vrai), la course est `unverifiable` : l'arrivée n'est pas enregistrée du tout (`_finishUnverified` : ni record local, ni envoi, ni fantôme, ni récompense, ni replay). Choix pour le record local : ne pas le garder, parce que son temps vient d'un état incertain et qu'un faux record bloquerait les vrais. `restart()` remet le drapeau à zéro.
- **Une construction de course qui échoue proprement.** Le constructeur de `RaceSession` libère ce qu'il avait créé (`_abortBuild`) avant de relancer l'exception ; `App.playTrack` et `openTheater` la rattrapent (`_raceBuildFailed`) : session et mode cohérents, retour au menu, à la liste, à la fiche du circuit ou au salon, message au joueur. La fiche du circuit ne propose « Regarder » et « Laboratoire » que si les commandes du record se décodent.
- **Jeton de génération.** Tout ce qui suit un `await` dans `App.onRaceFinished` vérifie `session._finishGen === gen` (incrémenté par `_finish` et `restart()`) : la garde par identité d'objet ne voit pas un redémarrage de la même session. Les données de l'arrivée (`lastRun`, temps intermédiaires) sont lues avant l'attente.
- **Une réponse tardive ne touche pas à l'interface.** `_ensureLocalRecord` renvoie s'il a écrit ; seulement alors `refreshProgress` met à jour l'écran affiché, sans fermer de panneau ni voler le focus, défilement et focus des listes rendus.
- Tests : les parcours « cycle de vie » de `tools/test-browser.mjs`.

