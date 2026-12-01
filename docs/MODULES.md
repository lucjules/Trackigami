# Index des modules

*Fichier généré par `npm run docs` (`tools/gen-docs.mjs`) : ne pas le modifier à la main. Le rôle de chaque module est la première phrase du commentaire de tête du fichier.*
La vue d'ensemble (principes, déterminisme, flux d'une course) est dans [ARCHITECTURE.md](ARCHITECTURE.md).


## `js/`

| Fichier | Rôle |
| --- | --- |
| `a11y.js` | Accessibilité (Trackigami Evolution, E22) : réduction des animations. Réglage `reduceMotion` : 'auto' suit le système (prefers-reduced-motion), 'on' réduit toujours, 'off' jamais. Réduites : transitions des écrans et des fenêtres coupées (classe body.reduce-motion, css/style.css), tremblements et effets de caméra du ressenti à zéro (race/camera.js). Rien ne change dans la course. |
| `academy.js` | Académie : six leçons guidées, de très courts circuits qui apprennent UNE chose chacune (conduite, dérapage, mini-turbo, réception, plaque de transformation, obstacles), avec un objectif à réussir. Données et règles pures ; l'écran et le lancement sont dans app/academy.js. Aucune médaille, aucun record, aucune statistique : on s'entraîne. |
| `academyMech.js` | Académie, leçons par famille de mécanique (COMPLETE-008) : huit courtes leçons pour ce que la carrière fait rencontrer sans l'enseigner ailleurs que dans le wiki : gravité et inversion, murs et plafonds, eau et bateau, deltaplane, verre, aimant, obstacles animés, portes logiques. Les six leçons d'origine (academy.js : conduite, dérapage, mini-turbo, réception, plaque, obstacles) ne changent pas, ni leur diplôme ; ces huit-ci sont à part (« Mécaniques » dans le menu de l'Académie), ne comptent pas dans le diplôme, et rapportent les mêmes pièces la première fois. |
| `account.js` | Comptes Trackigami : pseudo + mot de passe, sauvegarde cloud entre appareils. Les invités restent locaux. |
| `accountRules.js` | Règles des comptes PARTAGÉES entre le jeu (js/account.js) et la fonction serveur « account-recovery » (supabase/functions/account-recovery) : pseudo, mot de passe, code de secours. |
| `accountUi.js` | Fenêtres du COMPTE (Garage › Compte) : changer le mot de passe, créer / régénérer le code de secours, et le bloc d'état du code (COMPLETE-003). |
| `aids.js` | Aides à la conduite (Trackigami Evolution, E22) et réglage de la réponse du volant. Elles agissent sur les COMMANDES, avant leur enregistrement : le replay, les fantômes et la vérification serveur rejouent les commandes effectives, sans relancer les aides (la course se rejoue à l'identique). Une course avec aides va dans la catégorie de record « assisté » (étiquette « as-1 », variants.js) : son propre classement, sans médailles ni pièces ; elle ne compte ni en saison, ni en duel, ni en tournoi. |
| `ambiance.js` | Ambiance d'un circuit (0.9.18) : le MOMENT de la journée, la BRUME et la MUSIQUE, au choix de l'auteur, par-dessus le décor. Purement visuel et sonore : aucun effet sur la physique, les temps ni la signature du circuit (changer l'ambiance ne fait perdre ni la vérification ni les records). Module sans rendu : resolveAmbiance renvoie les réglages à appliquer à la scène (scenery.js). |
| `audio.js` | Effets sonores synthétisés (Web Audio API). La musique est gérée à part (voir music.js). |
| `AudioEngine.js` | Moteur de musique procédurale « French Touch / rally house / nu-disco » à ~124 BPM, 100 % Web Audio API (aucun fichier audio). |
| `authorProof.js` | Preuve du temps de l'auteur (Phase 2 backend) : la course de VÉRIFICATION faite dans l'éditeur. Publier un circuit envoie cette course au serveur, qui la REJOUE sur le code publié : le temps de l'auteur est celui du rejeu, jamais une affirmation du client (js/verify.js, verifyPublish). |
| `autopilot.js` | Pilote automatique simple qui suit la ligne centrale d'un circuit scripté. |
| `boot-guard.js` | Garde du démarrage (script classique, chargé AVANT js/main.js : il tourne même quand les modules du jeu ne se chargent pas). |
| `builtinKeys.js` | Alias de clés des circuits intégrés : ancienne clé b-… → nouvelle clé (RISK-001), pour qu'un circuit officiel dont la clé change ne fasse perdre ni records, ni médailles, ni verrous. |
| `camflip.js` | Retournement de la caméra quand la gravité s'inverse (plaque d'inversion). |
| `camprefs.js` | Caméras personnalisées (lot 11) : jusqu'à 6 caméras de course en plus des 4 d'origine, réglées par le joueur. |
| `camrig.js` | Aides de caméra de poursuite (phase 1 après l'audit 0.9.59) : anticipation des virages, compensation du retard de suivi à haute vitesse, visée vers la zone de réception pendant un saut, pente de la route, et transition « voiture quittant un ruban » (mur, looping, vrille). |
| `career.js` | Mode carrière (v1.5) : les circuits intégrés, rangés du plus facile au plus dur, sont regroupés en chapitres de 6. Un chapitre s'ouvre avec 4 médailles dans le précédent. Chaque circuit a un objectif bonus qui rapporte des pièces une fois. |
| `careerEnd.js` | Fin de carrière (COMPLETE-013) : la définition de « carrière complète », le bilan exact et la règle « l'écran de fin s'affiche une fois ». |
| `carModel.js` | Modèles 3D de la voiture et de la moto (low-poly, originaux), construits par code. |
| `categoriesFaisables.js` | Catégories de record que le pilote automatique FINIT, par circuit officiel (GAME-006) : données GÉNÉRÉES par tools/categories-faisables.mjs (npm run categories), à ne pas modifier à la main. |
| `chain.js` | Épreuve « chapitre d'une traite » (COMPLETE-014, docs/CHAPITRE-D-UNE-TRAITE.md) : les 6 circuits d'un chapitre de la carrière à la suite, au temps cumulé, avec un classement dédié. Module pur (ni rendu ni navigateur), dans la FERMETURE de la vérification serveur (verify.js : verifyChain) : le jeu et le serveur calculent la même clé et retrouvent les mêmes circuits. |
| `chainRun.js` | Un enchaînement « chapitre d'une traite » en cours (COMPLETE-014, docs/CHAPITRE-D-UNE-TRAITE.md), côté jeu. Module pur (testé sous Node : tools/test-chain.mjs). |
| `cloudsave.js` | Sauvegarde cloud : quelles données partent dans le cloud, et comment fusionner deux versions. |
| `config.js` | Réglages propres à un DÉPLOIEMENT du jeu : le serveur en ligne (classements, communauté, comptes, salons) et le relais réseau du multijoueur. |
| `connect.js` | Raccords entre pièces (phase 1 de l'après-audit 0.9.59) : extrémités d'une pièce, repère de la route à chaque bout, et recherche de la pièce qui se raccorde à une extrémité donnée. Module PUR (aucun rendu, aucun DOM, aucune physique) : il sert au vérificateur (continuity.js), à l'outil « prolonger » de l'éditeur et à la matrice de compatibilité (tools/matrice-pieces.mjs). |
| `constants.js` | Dimensions du monde (en mètres) : case de 32 m, route de 24 m de large, niveau de 6,4 m. |
| `continuity.js` | Continuité physique d'un circuit (phase 1 après l'audit 0.9.59) : ce que le vérificateur d'extrémités (editorTools.checkTrack) ne voit pas. |
| `cosmetics.js` | Catalogue de personnalisation du véhicule. 100 % visuel : aucune de ces options ne modifie la physique (voir CAR dans physics.js, qui ne dépend pas du modèle 3D). |
| `cover.js` | La caméra est-elle à l'abri (0.12.2) ? Dans un tunnel, dans un tube, ou juste sous une route : la météo décorative (pluie, neige…) s'y estompe au lieu de tomber à travers le toit. Purement visuel : la course ne l'utilise pas. |
| `custom.js` | Voiture personnalisée (lot 10) : pièces libres, peinture avancée, dessin 16×16, effets, code partageable « SHC1: ». |
| `customCar.js` | Rendu de la voiture personnalisée (lot 10) : pièces libres, livrée (dégradé, motif, dessin 16×16, texte, numéro) et plaque d'immatriculation. |
| `customDeco.js` | Pièces décoratives personnalisées (lot 12) : un petit objet que le joueur assemble avec des formes simples et pose dans l'éditeur comme n'importe quelle décoration. |
| `customDecoBuild.js` | Géométrie des pièces décoratives personnalisées (lot 12) : construction sur un GeoBuilder. Données et validation : customDeco.js. |
| `daily.js` | Défi du jour (v1.5) : un circuit généré à partir de la date. Tout le monde a le même circuit le même jour, sans serveur. Le pilote automatique vérifie qu'il est faisable et fixe les médailles, comme pour les circuits intégrés. |
| `dataExport.js` | Export des données du joueur (RGPD : droit d'accès et de portabilité, 0.12.4) : un fichier JSON lisible avec ce que cet appareil garde (stockage local du joueur en cours) et, s'il a une session en ligne, ce que le serveur garde à son nom, lu table par table avec SES droits (ce qu'il peut lire, rien de plus : les règles de la base s'appliquent). Aucun jeton de session n'entre dans le fichier. Module pur (testé sous Node : tools/test-legal.mjs). |
| `decoData.js` | Données des décorations (sans dépendance au rendu). |
| `decoPack.js` | Constructeurs du pack de décorations 0.9.3 (voir decoPackData.js pour la liste). Coordonnées locales, base à y = 0, 1 unité = 1 m. |
| `decoPackData.js` | Pack de décorations 0.9.3 (≈ 200 objets) : données seules (identifiant, nom, icône), sans dépendance au rendu. |
| `decoPrimitives.js` | Primitives de géométrie low-poly des décorations (coordonnées locales, base à y = 0, 1 unité = 1 m) : cylindre, cône, sphère, octaèdre, membre, étoile… Elles écrivent des triangles dans un GeoBuilder (geo.js). decos.js et decoPack.js s'en servent ; aucune ne dépend du rendu Three.js. |
| `decorSeries.js` | Séries de décor du garage (COMPLETE-018 : un débouché aux pièces ◆ une fois le garage entier acquis). Données pures (aucun import) : une série par décor de la carrière (themes.js), 100 % VISUELLE comme tout le catalogue (tools/test-cosmetics-physics.mjs le prouve : la physique n'importe aucun module de personnalisation, et chaque élément construit donne la même course). Chaque série apporte quatre éléments payants, de quatre catégories différentes, qui ne demandent aucun modèle 3D neuf : led     une couleur de LED            trail   une couleur de traînée |
| `decos.js` | Décorations à placement libre : panneaux, formes, murs et toits, nature, plaque image. |
| `difficulty.js` | Indice de difficulté d'un circuit, estimé d'après sa GÉOMÉTRIE seulement (aucune simulation) : on le calcule pour chaque carte de la communauté et à la publication, instantanément, sur n'importe quel circuit (un circuit d'éditeur n'a pas de ligne centrale pour le pilote automatique). Mêmes ingrédients que tools/difficulte.mjs (qui, lui, mesure la course du pilote) : virages serrés, très grands virages, murs, loopings, dénivelé, obstacles, pièces mobiles, revêtements piégeux, longueur. Les seuils des étoiles sont calés sur les circuits intégrés (tools/test-difficulte.mjs). |
| `dmath.js` | Mathématiques déterministes pour tout ce qui décide du résultat d'une course (physique, géométrie des pièces, pilote automatique, défi du jour). |
| `dom.js` | Aides DOM partagées par tous les écrans. |
| `editor.js` | Éditeur de circuits : pièces sur grille, niveaux, rotation, revêtements réglables, options (envers, sans bordures, tunnel), décorations libres, vérification, historique. |
| `editorPick.js` | Sélection par rayon dans l'éditeur, avec calques. |
| `editorTools.js` | Outils de l'éditeur (v1.5) : sélection de zone et presse-papiers, vérificateur de circuit, miniatures vues de dessus. Aucun rendu 3D ici : seulement des données. |
| `envFx.js` | Effets visuels et sonores des environnements déterministes (E19, sim/env.js) : flaques et plaques de givre posées sur la route, pluie dont la densité suit l'intensité de la course (conditions qui varient), éclaboussures et bruit d'eau dans une flaque, crissement sur le givre, souffle des rafales. Purement visuel et sonore : tout ce qui compte pour la course est dans la physique (sim/env.js), qui ne dépend pas d'ici. |
| `errorReport.js` | Erreurs du jeu remontées au serveur (0.12.5), ANONYMES et seulement avec l'accord du joueur : le même accord que les statistiques (réglage `telemetry`, voir telemetry.js et la page Confidentialité). Elles servent à corriger les plantages que personne ne signale. |
| `extend.js` | Outil « Prolonger » de l'éditeur : à partir de l'extrémité libre d'une pièce, trouve où poser la pièce choisie pour qu'elle se RACCORDE (position, hauteur, cap et roulis). Module pur (aucun rendu, aucun DOM) : l'éditeur (editor/tools.js : extend) n'a plus qu'à poser le résultat. |
| `families.js` | Familles de pièces et « caractéristiques » (Phase 2). |
| `favorites.js` | Circuits favoris (Race Hub) : une référence par circuit, rangée dans le profil (donc dans la sauvegarde cloud du compte). Module pur, testé sous Node. |
| `feedback.js` | Avis d'un testeur (phase 4 de la 1.0) : les questions, les valeurs permises et l'avis envoyé au serveur (supabase/etape19-avis.sql, submit_feedback). |
| `feel.js` | Ressenti de course (0.9.20) : de petits retours visuels, sonores et tactiles qui ponctuent la conduite, calculés d'après l'état de la voiture. Tout est VISUEL / SONORE / TACTILE : rien ici ne touche à la physique, aux temps ni aux replays (la voiture roule exactement pareil avec ou sans). Fonctions pures, sans rendu : race.js les appelle et applique le résultat (caméra, HUD, audio, manette). |
| `fold.js` | Signature visuelle « pliage » (COMPLETE-021) : le calendrier et les formes des animations qui « déplient » le circuit. Module PUR (aucun rendu, aucun import) : testé sous Node ; trackMesh.js l'applique aux tronçons du maillage (TrackView.foldIn / settle), les écrans l'ont en CSS (css/style.css : screen-fold). VISUEL SEULEMENT : aucune physique, aucun chrono, aucune commande n'y touche ; coupé quand les animations sont réduites (a11y.js, App.motionOff). |
| `garage.js` | Garage : personnalisation purement visuelle du véhicule (forme, couleurs, LED, dessins, ornements, ailerons, roues). Aucune option ne change les performances. |
| `geo.js` | Petit constructeur de géométrie low-poly (triangles non indexés + couleurs par sommet => rendu "facetté" en un seul appel de dessin). |
| `ghostFormat.js` | Format des fantômes enregistrés : une pose (x, y, z + quaternion) tous les GHOST_EVERY pas de course, plus la liste des changements de véhicule. |
| `ghostPaces.js` | FICHIER GÉNÉRÉ par tools/ghost-rythmes.mjs (COMPLETE-009) : ne pas modifier à la main. Pour chaque circuit officiel : h = empreinte du circuit (la fin de sa clé b-), m = les seuils des médailles [cristal, or, argent, bronze] pour lesquels les rythmes ont été calculés, p = le rythme du pilote automatique (js/pace.js) qui fait tourner le fantôme à ce seuil, t = le temps que fait alors le fantôme (s). Le jeu n'utilise une entrée que si h et m sont ceux du circuit joué (sinon : le fantôme or, comme avant). Vérifié par npm test ; refaire : node tools/ghost-rythmes.mjs --update |
| `ghostTarget.js` | Quel fantôme de médaille montrer (COMPLETE-009) : la prochaine médaille à gagner (bronze → argent → or → cristal), au rythme calibré de ce circuit (js/ghostPaces.js, js/pace.js). |
| `hudMessages.js` | Messages au centre de l'écran en course : courts, triés par importance, jamais empilés. Minimaliste. |
| `hudProfile.js` | Profils de HUD (Trackigami Evolution, E5) et réglages du HUD d'entraînement. Un profil choisit ce qui s'affiche PAR-DESSUS la personnalisation du joueur (lot 11 : un élément caché par le joueur reste caché) ; « Entraînement » ajoute les outils d'analyse en direct (race/training.js). |
| `i18n.js` | Internationalisation (français / anglais) : noyau, sans aucune dépendance au navigateur (testé sous Node). |
| `inbox.js` | Boîte de réception (COMPLETE-015) : ce qui s'est passé depuis la dernière fois que le joueur l'a ouverte. « X a battu ton temps sur Y », duels qui l'attendent ou réglés, nouvelle saison et fin de saison, circuits publiés par les auteurs qu'il suit. Le client de la fonction inbox_summary (supabase/etape23-amorces.sql). |
| `input.js` | Entrées : clavier (codes physiques => QWERTY et AZERTY), manette, tactile. |
| `inspector.js` | Mode Inspection de l'éditeur : sélection d'une pièce ou d'une décoration, panneau de propriétés généré selon l'objet, et gizmos 3D (TransformControls : flèches de déplacement, cercles de rotation). |
| `joins.js` | Raccords d'orientation (0.9.3) : une route sur un mur ne se raccorde pas directement au sol, il faut une transition. |
| `keyAlias.js` | Alias local des clés de circuits de joueurs : ancienne clé u-… → nouvelle (TECH-039, phase 7, 0.16.6). |
| `legal.js` | Pages légales (0.12.4) : crédits et licences, confidentialité, mentions légales, règles de la communauté. Une seule source, en français et en anglais, affichée dans le jeu (js/app/legal.js) et par la page autonome legal.html (lien partageable, lisible sans lancer le jeu ni créer de compte). |
| `legalPage.js` | Page autonome legal.html (0.12.4) : affiche une page légale (?p=confidentialite \| mentions \| regles \| credits) dans la langue choisie (?lang=fr \| en ; sinon la langue réglée dans le jeu sur cet appareil, sinon celle du navigateur). Les textes sont ceux du jeu (js/legal.js). |
| `logicText.js` | Logique du circuit en phrases, et ses vérifications (éditeur de logique, E11). Module pur, testé sous Node (tools/test-logique.mjs). |
| `lossMessage.js` | Ce que la lecture d'un code de circuit n'a pas pu garder, DIT au joueur dans sa langue (TECH-060, phase 7). Les données viennent du noyau (track.js : lossParts, lossBlocking, qui n'importe pas l'i18n : il est dans la fermeture de js/verify.js) ; les phrases sont des modèles du dictionnaire (i18n/en/editor.js), assemblés par t() : en français le texte est exactement celui de track.js : lossText. Utilisé par l'éditeur (ouverture d'un circuit, import d'un code), l'import communautaire et le lien de partage. |
| `main.js` | Point d'entrée : crée le moteur de rendu et orchestre menu / course / éditeur. |
| `mathutil.js` | Petits utilitaires numériques partagés (la physique, l'audio, les traînées). Ne dépend de rien. |
| `mechanics.js` | Mécaniques de jeu (COMPLETE-007) : le catalogue de ce qu'un circuit peut faire découvrir (revêtements, plaques, obstacles, murs et plafonds, gravité, logique…), leur détection dans un circuit À PARTIR DES DONNÉES EXISTANTES (aucun circuit n'est touché : les clés b- restent celles de tracks.js), et le champ de profil « mécaniques découvertes » (profile.mech) avec sa règle de fusion entre appareils. Module pur (aucun DOM, aucun réseau) : testé sous Node (tools/test-mecaniques.mjs). |
| `medals.js` | Médailles : leur ordre (de la meilleure à la moins bonne) et leur attribution selon un temps. |
| `mods.js` | Paquets de personnalisation « mods » (lot 13) : un seul code « SHX1: » qui regroupe ma voiture, mon interface, mes caméras, mes pièces décoratives et mes modes. |
| `music.js` | Musique du jeu, entièrement synthétisée (AudioEngine.js) : un groove house dans les menus, une musique chill pendant les courses, dont l'intensité suit la vitesse. Coupure nette entre les deux. (0.12.4 : le MP3 du menu, dont l'auteur et la licence n'étaient pas connus, est retiré.) |
| `musicVariantEngine.js` | Jeu des variantes musicales (musicVariants.js) : les voix, le budget et la mise au rebut des nœuds. Ces méthodes s'ajoutent au prototype d'AudioEngine (voir AudioEngine.js) ; `this` est le moteur. Rien de ce fichier ne tourne tant qu'aucune variante n'est demandée : le menu (« house ») et le chill d'origine passent par le code d'avant, inchangé. |
| `musicVariants.js` | Identité musicale par décor (COMPLETE-006) : douze variantes de la musique de course, une par décor de themes.js. Module de DONNÉES (client) : aucun accès à Web Audio ici ; AudioEngine.js (via musicVariantEngine.js) les joue. Rien de ce fichier n'entre dans la fermeture du serveur ni dans le noyau de simulation. |
| `mutations.js` | Défi du jour 2 (Trackigami Evolution, E13) : la MUTATION du jour et les SÉRIES de jours. |
| `obstacleMesh.js` | Modèles 3D animés des obstacles (voir obstacles.js pour la physique). |
| `obstacles.js` | Obstacles (0.9) : objets posés librement comme les décorations, mais qui comptent pour la physique. Leur mouvement ne dépend que du chrono de la course (pas fixe), donc il est identique en course, en replay, après un retour au checkpoint et dans la vérification en ligne. Ce module n'a aucune dépendance au rendu. |
| `officialCopy.js` | Copie d'un circuit officiel dans l'éditeur (COMPLETE-019). Module pur (ni rendu ni navigateur), dans la FERMETURE de la vérification serveur (verify.js) : le jeu et le serveur appliquent la même règle de publication. |
| `online.js` | Fonctions en ligne (Supabase) : pilote anonyme, circuits de la communauté. |
| `orient.js` | Orientations d'une route et chemins de transitions (phase 3). Module PUR : géométrie des extrémités et table des pièces de transition, rien d'autre. |
| `pace.js` | Rythme du pilote automatique d'un fantôme (COMPLETE-009 : le fantôme de la prochaine médaille). |
| `particles.js` | Particules low-poly (petits tétraèdres instanciés) : poussière, étincelles, éclats. |
| `photo.js` | Mode photo du Replay Theater (COMPLETE-020) : enregistrer une image de la scène 3D vue par la caméra libre, interface masquée. Module sans dépendance au jeu (il prend un canvas) ; la mise en scène (pause, caméra libre, interface masquée) est dans theater/session.js. VISUEL SEULEMENT : il lit l'image du canvas, n'écrit rien dans la course. |
| `physics.js` | Physique de la voiture : pas fixe, déterministe, sans moteur externe. |
| `pieceFacts.js` | GÉNÉRÉ par `node tools/matrice-pieces.mjs --update` (docs/MATRICE-PIECES.md) : ne pas modifier à la main. |
| `pieces.js` | Définition des pièces de circuit, des revêtements et de leur géométrie "analytique" (utilisée à la fois par la physique et par les maillages). |
| `placement.js` | Validateur de placement de l'éditeur (phase 8 : TECH-003, TECH-052, TECH-053 ; transversal TRANS-01). UNE fonction dit si une pièce peut être posée (ou une pièce existante modifiée) et ce que la pose retire : toutes les écritures de pièces de l'éditeur passent par elle (pose et aperçu, collage, inspecteur, gizmo, Maj + glisser, duplication, options et mouvement — par la garde du circuit, Track.placementGuard —, changement de type, pot de peinture, Prolonger et ses raccords automatiques). |
| `playerCard.js` | Fiche publique d'un joueur (COMPLETE-023) : le client de la fonction player_card (supabase/etape24-fiche-joueur.sql) et la remise en forme de sa réponse. |
| `playerText.js` | Texte de joueur, côté traduction (RISK-002) : le traducteur DOM anglais (i18n/dom.js) réécrit tout ce que le jeu écrit en français, y compris, sans cela, le nom d'un circuit, un pseudo ou un commentaire. Les gabarits `innerHTML` marquent leurs contenus de joueurs avec OFF (dom.js) ; ce module sert aux textes écrits en `textContent` dont la source peut être OFFICIELLE (circuits de la carrière, défi du jour : à traduire) ou d'un joueur (à laisser tel quel). |
| `prefabs.js` | Prefabs de l'éditeur (0.9.18) : des morceaux de circuit réutilisables (chicane, looping + sortie, saut…), qu'on colle comme le presse-papiers ; on peut aussi enregistrer SA sélection, la nommer et la partager par un code « SHP1: ». Un prefab est un presse-papiers (editorTools.copyRect) : { w, h, tiles, decos } en coordonnées relatives. Module sans rendu ni stockage : la bibliothèque locale est dans storage.js. |
| `profile.js` | Profil du joueur : pièces, objets débloqués, équipement, code de sauvegarde. |
| `progression.js` | Progression du pilote (Trackigami Evolution, E14) : EXPÉRIENCE et NIVEAUX, LICENCES, DÉFIS DE MAÎTRISE, et cosmétiques débloqués par le niveau. |
| `quality.js` | Qualité graphique : profils (Ultra → Potato), détection automatique (benchmark invisible sur l'animation du menu), gestionnaire qui applique un profil au WebGLRenderer et à la scène, et filet de sécurité en course. |
| `race.js` | Session de course : boucle à pas fixe, caméra, fantôme, HUD, effets. |
| `raceLogic.js` | Règles de course (sans rendu) : checkpoints, arrivée, points de réapparition. |
| `remoteCar.js` | Voiture fantôme d'un adversaire (multijoueur) : traverse tout, ne collisionne avec rien, ne s'affiche que par ce que le réseau en dit. Plus elle est loin de la caméra du joueur local, plus son matériau s'assombrit. |
| `renderOptions.js` | Réglages de rendu partagés par la construction des maillages du circuit : fixés par le profil de qualité et par l'accessibilité (main.js, app/settings.js), lus par trackGeometry.js et trackMesh.js. Un seul objet visible ici, au lieu de trois variables de module modifiées par des fonctions éparpillées. |
| `replay.js` | Replays et fantômes (v1.5). La physique est déterministe (pas fixe) : il suffit d'enregistrer les commandes de chaque pas pour rejouer une course à l'identique. |
| `rewards.js` | Récompenses (0.9.18) : titres affichés au classement, éléments EXCLUSIFS du garage (qui ne s'achètent pas), collections à thème. Données et règles pures : le contexte (médailles, défis, leçons…) est rassemblé par app/rewards.js, ici on décide seulement ce qui est mérité. Rien ne touche à la physique ni aux temps : tout est visuel. |
| `ribbons.js` | Rubans 3D : toute portion de route qui n'est pas un simple « sol ». |
| `rules.js` | Règles de partie et modes de jeu (lot 13). Une RÈGLE est un réglage de départ qu'un circuit sait déjà porter (gravité de départ, vitesse de départ, véhicule de départ, hors-piste, tours) ou une transformation du circuit (sans obstacles) : rien de nouveau dans la physique, aucune voiture ne change de performances. Un MODE réunit des règles, un objectif et un nom ; il se joue sur n'importe quel circuit, sans records ni classements (le circuit transformé n'est plus celui des classements), et se partage par un code « SHM1: ». |
| `rulesCore.js` | Règles de partie : le noyau sans dépendance (validation et application au circuit). Il est dans la fermeture de la vérification serveur (js/verify.js, via variants.js : les variantes de records sont des règles) : il n'importe que obstacles.js, jamais le profil ni le stockage. |
| `runStats.js` | Statistiques d'une course, lues par les objectifs bonus (career.js : goalMet), l'Académie, les modes, l'expérience et le coach. |
| `scenery.js` | Décors : ciel, lumière, terrain facetté et objets, selon le thème du circuit. |
| `scripts.js` | Scripts de circuit (lot 12) : des déclencheurs posés sur une case du circuit. Quand la voiture passe dessus, UN effet visuel ou sonore se produit (message, moment de la journée, météo, brume, musique, éclat, secousse, son). Hors signature (comme l'ambiance) : ni records, ni vérification, ni physique. |
| `seasons.js` | Saisons hebdomadaires (Trackigami Evolution, E15) : la saison N dure une semaine, du lundi 00:00 UTC au lundi suivant (la saison 1 commence le 9 novembre 2026, comme supabase/etape11-saisons.sql : un test compare les deux). Ses trois circuits, tirés de la carrière d'après le numéro, sont les mêmes pour tout le monde ; leurs temps sont des catégories de record « b-…~v1.sea-N » (variants.js), que le serveur n'accepte que pendant la semaine N (verify.js). Le pool de chaque saison est FIGÉ (SEASON_POOLS, plus bas). Les points et les divisions se calculent en base, depuis les temps vérifiés (aucun point n'est déclaré par le jeu). |
| `simulation.js` | Simulation d'une course : UNE voiture (CarPhysics), ses règles (RaceLogic) et l'enchaînement exact d'un pas, en un seul endroit. |
| `skids.js` | Traces de pneus : bandes sombres posées sur la route pendant les glisses et les gros freinages. |
| `skills.js` | Académie 2 (Trackigami Evolution, E12) : des COMPÉTENCES (trajectoire, freinage, dérapage, sauts) et des EXERCICES ÉVALUÉS. Chaque exercice est un court circuit avec un objectif MESURÉ par l'analyse (analysis/drill.js : la course rejouée à partir de ses commandes), noté bronze, argent ou or. |
| `solids.js` | Solides (0.9.68) : décorations « en dur » que la voiture ne traverse pas. Étape 1 : piliers et poutres ; étape 2 : murs et blocs. |
| `spill.js` | Débordement des routes inclinées dans les cases voisines (phase 3 de la 1.0 ; audit du rendu 0.12.2, sonde « emprise ») : une pente posée sur un mur ou à 45° est une route verticale (ou penchée) INCLINÉE : ses bords haut et bas avancent dans la case d'avant et dans celle d'après (jusqu'à 7,5 m pour la pente raide de 4 cases). La pièce qui la prolonge s'y raccorde, c'est voulu ; une AUTRE pièce posée là, aux mêmes niveaux, serait traversée. |
| `storage.js` | Persistance locale (navigateur) : réglages, records + fantômes, circuits perso. |
| `telemetry.js` | Statistiques de jeu ANONYMES (avec l'accord du joueur) : temps de fin, abandons, essais par circuit (intégré, défi du jour, de joueur). |
| `themes.js` | Les 12 décors (thèmes visuels) du jeu : identité, nom et ordre de la carrière. Module de données pur (aucun rendu). |
| `tileInfo.js` | Aides « pures » (sans DOM ni 3D) de l'éditeur et de l'inspecteur, faciles à tester. |
| `tilt.js` | Direction par inclinaison du téléphone (COMPLETE-024) : le capteur d'orientation (DeviceOrientation) donne un volant analogique, comme une manette ou le pouce. |
| `track.js` | Modèle de circuit : liste de pièces posées sur une grille, index spatial, requêtes de surface pour la physique, sérialisation en code partageable. |
| `trackDescriptor.js` | Descripteur de circuit : UNE description d'un circuit quelle que soit sa source (carrière, défi du jour, mes circuits, communauté), pour le Race Hub et tout écran qui présente un circuit avant de le lancer. Module pur (sans DOM ni rendu : testé sous Node). |
| `trackGeometry.js` | Géométrie du circuit : la forme 3D de chaque pièce (route, bordures, tunnel, revêtements, portiques, piliers) construite dans un GeoBuilder. |
| `trackMesh.js` | Maillage du circuit à partir des pièces : matières, tronçons statiques reconstruits à la demande, pièces mobiles, obstacles, lampes. |
| `tracks.js` | Circuits intégrés (créations originales), décrits avec le constructeur "tortue" (voir scriptTrack dans track.js). Les temps de médailles sont en secondes. |
| `trail.js` | Traînée lumineuse du véhicule (cosmétique) : un ruban derrière la voiture, TOUJOURS présent (même à l'arrêt, très discret), dont l'intensité, la longueur et la largeur suivent la vitesse et le boost. Un ruban 3D avec une opacité par sommet (additif) : pas de particules qui apparaissent et disparaissent. |
| `ui.js` | Interface DOM : écrans, HUD, fenêtres modales, notifications. |
| `uitheme.js` | Thèmes et disposition de l'interface (lot 11) : couleurs, police, arrondis, compteur de vitesse, taille et place des éléments du HUD. |
| `updateCheck.js` | Nouvelle version en ligne (0.13.1) : un onglet resté ouvert ne savait jamais qu'une version plus récente était publiée, et pouvait même charger des fichiers des deux versions (écrans ouverts plus tard) : affichages bizarres. Le jeu relit donc js/version.js sur le réseau toutes les 30 minutes et au retour sur l'onglet ; si la version a changé, il propose de recharger (js/app/update.js), jamais au milieu d'une course. |
| `variants.js` | Variantes de records (Trackigami Evolution, E3) : des catégories de classement sur un même circuit (départ en moto, gravité lunaire, sans obstacles…), SÉPARÉES du record officiel. Une variante est un jeu de règles (rulesCore.js) appliqué à une copie du circuit : rien de neuf dans la physique. Elle voyage dans la clé de classement, sans aucune migration de la base : |
| `vehicleSound.js` | Sons propres à chaque véhicule (COMPLETE-017) : les paramètres que GameAudio.engine (audio.js) vise à chaque image. Module PUR : aucun accès à Web Audio, aucune dépendance, aucune écriture dans l'état de la course ; il lit l'état qu'on lui donne (vitesse, gaz, dérapage, boost, aspiration, véhicule) et rend des nombres. |
| `verify.js` | Vérification d'une course (classements en ligne). Module sans rendu ni navigateur : il est utilisé par la fonction serveur Supabase (supabase/functions/submit-score), qui l'EMBARQUE avec ses dépendances dans un fichier autonome (`npm run build:function`, tools/build-function.mjs : Supabase refuse d'importer du code depuis un site au déploiement). |
| `version.js` | Numéros de version du jeu (une seule source), et son nom. |
| `videoExport.js` | Export d'un replay en vidéo : le canvas 3D est enregistré (MediaRecorder) pendant que le replay se joue, puis proposé en téléchargement (WebM). |
| `wallet.js` | Portefeuille de pièces ◆ : modèle ADDITIF, fusionnable entre appareils sans rien perdre ni rien créer (TECH-029, 0.16.10). Module pur (aucun stockage, aucun réseau). |
| `weather.js` | Météo décorative (lot 12) : pluie, neige, braises, poussière, pétales. Un nuage de points qui suit la caméra ; aucun effet sur la course. |
| `welcome.js` | Écran d'accueil : le menu principal ne s'ouvre qu'une fois le pseudo défini. |

## `js/analysis/`

| Fichier | Rôle |
| --- | --- |
| `coach.js` | Coach (Trackigami Evolution, E7) : des conseils LOCALISÉS (un secteur, un endroit) et JUSTIFIÉS par les mesures de deux courses projetées sur la même référence (analysis/reference.js). On ne conseille que là où du temps a été perdu : une course identique à la référence ne reçoit aucun conseil. Module pur, testé sous Node (tools/test-coach.mjs) ; le texte est en français (la clé de la traduction, comme partout). |
| `drill.js` | Mesure d'un exercice de l'Académie (Trackigami Evolution, E12) : la course est REJOUÉE à partir de ses commandes (traceFromInputs, le même pas que la course et le serveur), puis mesurée par l'analyse : temps et vitesse moyenne dans des zones du circuit, chocs, réceptions, mini-turbos. |
| `events.js` | Bilan des évènements d'une course (analysis/trace.js) : chocs, réapparitions, réceptions, mini-turbos, temps en l'air. Module pur. |
| `lab.js` | Laboratoire de comparaison (Trackigami Evolution, E20) : rejoue les MÊMES commandes (une course enregistrée) sous deux réglages physiques et mesure l'écart avec l'analyse d'E4 (trace rejouée au bit près, référence de parcours, secteurs, écart de temps le long du circuit). Le circuit n'est jamais modifié : chaque réglage s'applique à une copie. Module pur, testé sous Node (tools/test-vehicles2.mjs). |
| `live.js` | Suivi en direct contre une course de référence (HUD d'entraînement) : à chaque image, la position de la voiture est projetée sur la référence de parcours (recherche fenêtrée : quelques dizaines de segments), et l'écart est le chrono moins le temps de la référence à cette distance. |
| `reference.js` | Référence de parcours : une ligne le long du circuit, graduée en mètres, sur laquelle on projette toute course pour la comparer à une autre (« à 820 m du départ, tu avais 0,4 s de retard »). Module pur, testé sous Node. |
| `sectors.js` | Secteurs et écarts entre deux courses projetées sur la même référence (analysis/reference.js). Module pur, testé sous Node. |
| `trace.js` | Trace d'une course (Trackigami Evolution, analyse) : ce qui s'est passé, échantillonné comme les fantômes (un point tous les GHOST_EVERY pas, soit 30 par seconde). Module pur, sans DOM ni rendu : testé sous Node (tools/test-analyse.mjs). |

## `js/app/`

| Fichier | Rôle |
| --- | --- |
| `academy.js` | Académie : menu des six leçons et des exercices évalués (E12), introduction, bilan à l'arrivée. Les données et les règles sont dans academy.js (leçons) et skills.js (compétences, exercices) ; la mesure d'un exercice, dans analysis/drill.js. |
| `careerEnd.js` | Fin de carrière (COMPLETE-013) : l'écran de conclusion (épreuve finale, bilan exact, générique). Les règles et le calcul du bilan sont dans careerEnd.js (pur, testé) ; ici on rassemble les circuits, les records et le profil LOCAUX (aucun appel réseau) et on affiche. Ces méthodes s'ajoutent au prototype de App (voir main.js). |
| `chain.js` | Épreuve « chapitre d'une traite » (COMPLETE-014, docs/CHAPITRE-D-UNE-TRAITE.md) : lancement depuis la carrière, entracte entre les manches, recommencer (action « recommencer », T par défaut : tout l'enchaînement, à la manche 1), arrivée (record local, envoi au classement dédié, rejoué par le serveur) et classement. |
| `community.js` | Communauté : partage, classements en ligne, publication, import de circuits et de fantômes, aide. |
| `competition.js` | Compétition asynchrone (Trackigami Evolution, E17) : duels classés entre amis (Elo) et tournois privés. Tout se joue sur des circuits de la carrière, sous des catégories de record « …~v1.duel-N » et « …~v1.tour-N » (variants.js) : la course est rejouée par le serveur comme toute autre, et les résultats, le classement Elo et la clôture sont calculés en base (supabase/etape12-competition.sql). Ces méthodes s'ajoutent au prototype de App. |
| `editorFlow.js` | Passages entre le menu et l'éditeur : ouverture, aide, retour, essai d'un circuit. |
| `feedback.js` | Avis des testeurs dans le jeu (phase 4 de la 1.0) : la fenêtre « Donner mon avis » (questions : js/feedback.js ; serveur : supabase/etape19-avis.sql), ouverte depuis Paramètres et la barre du bas de l'accueil, et proposée UNE fois après quelques courses aux joueurs qui ont accepté les statistiques. |
| `inbox.js` | Boîte de réception (COMPLETE-015) : le bouton « 📬 » du menu principal et sa fenêtre. Les données et les textes : js/inbox.js (une requête à l'ouverture du jeu, cache de quelques minutes, AUCUNE requête sans session). Ces méthodes s'ajoutent au prototype de App (voir main.js) : `this` est l'instance. |
| `lab.js` | Laboratoire de comparaison (Trackigami Evolution, E20) : depuis la fiche d'un circuit, rejoue les commandes du record personnel sous deux réglages physiques (profils, véhicules v1 / v2, adhérence, pluie) et affiche l'écart secteur par secteur et le long du circuit. Le calcul est dans analysis/lab.js ; le circuit n'est jamais modifié. Ces méthodes s'ajoutent au prototype de App. |
| `legal.js` | Pages légales dans le jeu (0.12.4) : confidentialité, mentions légales, règles de la communauté, crédits et licences (textes : js/legal.js), et export des données du joueur (js/dataExport.js). Ces méthodes s'ajoutent au prototype de App (voir main.js) : `this` est l'instance. |
| `mechanics.js` | Mécaniques de jeu (COMPLETE-007), côté écrans : la carte « Nouveau » de la fiche d'un circuit (Race Hub) et l'index « Mécaniques découvertes » du profil (Progression › Mécaniques). |
| `moderation.js` | Écran de modération (COMPLETE-004) : la file des contenus signalés, la fiche d'un contenu, masquer / rétablir, suspendre / réactiver un compte, le journal. |
| `modes.js` | Modes de jeu, règles de partie et paquets (lot 13) : l'interface. Les règles et validations sont dans rules.js et mods.js. Ces méthodes s'ajoutent au prototype de App. |
| `multi.js` | Multijoueur : accueil « Jouer en ligne » (partie rapide, créer, rejoindre, salons publics), salon en pleine page (joueurs, bots, réglages de partie, outils de l'hôte, messages rapides, journal), départ en course à plusieurs, classement de la salle avec écarts en secondes, championnat (manches). |
| `playerCard.js` | Fiche publique d'un joueur (COMPLETE-023) : la fenêtre « 👤 Fiche du joueur » (titre, médailles, records notables, circuits publiés, abonnés). Les données et leurs bornes : js/playerCard.js (client de supabase/etape24-fiche-joueur.sql). Ces méthodes s'ajoutent au prototype de App (voir main.js) : `this` est l'instance. |
| `profile.js` | Profil : compte, sauvegardes, import et export de sauvegarde. |
| `raceHub.js` | Race Hub : la fiche d'un circuit, avant de courir. Chaque sélection de circuit y mène (carrière, défi du jour, mes circuits, communauté, favoris) ; « Jouer » lance la course avec les options du descripteur (trackDescriptor.js), sans rien recalculer. |
| `rewards.js` | Récompenses côté application : rassembler les compteurs (médailles, leçons, défis du jour…), donner ce qui est mérité, afficher le titre choisi dans le profil. |
| `screens.js` | Écrans de liste : carrière, circuits du joueur, défi du jour, circuit suivant, menu, tutoriel. |
| `settings.js` | Réglages : qualité graphique et banc d'essai, commandes (clavier, manette), options, accessibilité. |
| `shared.js` | Éléments partagés par les familles de méthodes de App (voir main.js). |
| `theater.js` | Replay Theater : point d'entrée de l'application (« Revoir la course » à l'arrivée, « Regarder mon record » de la fiche du circuit). |
| `tilt.js` | Direction par inclinaison du téléphone (COMPLETE-024) : l'écoute du capteur et les réglages (Options › Commandes). Les calculs : js/tilt.js (pur). Désactivée par défaut. |
| `uicustom.js` | Personnalisation de l'interface (lot 11) : thème, couleurs, police, compteur de vitesse, éditeur de HUD (glisser-déposer) et éditeur de caméras. |
| `update.js` | Bandeau « nouvelle version » (0.13.1, js/updateCheck.js) : visible dans les menus et l'éditeur, caché pendant une course (body.in-race, css) : il réapparaît à l'arrivée. « Recharger » relance le jeu sur la nouvelle version ; « Plus tard » le retire pour cette session. |
| `wiring.js` | Branchement de l'interface : clics, actions du menu, de l'éditeur, tactile, manette, clins d'œil cachés. |

## `js/editor/`

| Fichier | Rôle |
| --- | --- |
| `cdeco.js` | « Mes pièces » : l'atelier de pièces décoratives de l'éditeur (lot 12). On assemble des formes simples, on voit la pièce de face et de dessus, on l'enregistre dans sa bibliothèque, puis on la pose comme n'importe quelle décoration. Les règles sont dans customDeco.js. Ces méthodes s'ajoutent au prototype de EditorSession. |
| `groups.js` | Groupes et calques de l'éditeur (Trackigami Evolution, E9) : des pièces et décorations rangées dans des groupes numérotés (1 à 63) et nommés. |
| `history.js` | État du circuit dans l'éditeur : instantanés, annuler / rétablir, enregistrement, nouveau circuit, essai. |
| `logicUi.js` | Éditeur de la logique du circuit (Trackigami Evolution, E11) : créer des règles ÉVÉNEMENT → CONDITIONS → ACTIONS sans écrire de code, les lire en phrases, voir ce qui empêcherait de finir, et les essayer (T : en essai depuis l'éditeur, chaque règle déclenchée est annoncée). Les règles agissent sur les groupes (▦, editor/groups.js). Ces méthodes s'ajoutent au prototype d'EditorSession : `this` est l'instance. Moteur : sim/logic.js. |
| `palette.js` | Palette de l'éditeur : boutons d'outils, familles de pièces, options, paramètres, aide à la compatibilité, menu. |
| `pointer.js` | Souris, tactile et manette dans l'éditeur : événements, survol, aperçu de la pose, case et décoration visées. |
| `prefabs.js` | Onglet « Prefabs » de la palette : coller un morceau tout fait (chicane, saut, looping…), enregistrer SA sélection sous un nom, la partager par code, importer le code d'un ami. |
| `preview3d.js` | Aperçu 3D d'une pièce perso (atelier « Mes pièces » de l'éditeur, E9) : les formes construites EXACTEMENT comme sur la piste (customDecoBuild.js, mêmes matières que le circuit), sur un petit canvas qui tourne lentement ; glisser pour tourner soi-même. Un seul rendu WebGL de plus, libéré à la fermeture de l'atelier (dispose). |
| `scriptsUi.js` | Déclencheurs de circuit dans l'éditeur (lot 12) : on pose des effets visuels et sonores sur des cases ; la voiture les joue en passant dessus. |
| `selection.js` | Sélection rectangulaire, copier / couper / coller, vue par niveau et repérage des problèmes. |
| `shared.js` | Éléments partagés par les familles de méthodes de EditorSession (voir editor.js). |
| `tools.js` | Outils d'édition : poser, peindre, remplir, gomme, pipette, options des pièces, décorations, niveau. |

## `js/garage/`

| Fichier | Rôle |
| --- | --- |
| `studio.js` | Atelier du garage (lot 10) : éditeur de voiture libre. Onglets : Pièces, Peinture, Dessin, Effets, Code. |

## `js/i18n/`

| Fichier | Rôle |
| --- | --- |
| `boot.js` | Démarrage de l'internationalisation : choix de la langue, chargement du dictionnaire, traducteur DOM, sélecteurs de langue. |
| `dom.js` | Traducteur DOM : traduit à la volée ce que le jeu écrit dans la page (voir i18n.js pour le principe). |
| `en.js` | Dictionnaire anglais : l'assemblage des dictionnaires par domaine (js/i18n/en/*.js). Chargé à la demande (voir i18n/boot.js). |
| `es.js` | Dictionnaire espagnol (COMPLETE-022) : l'assemblage des dictionnaires par domaine (js/i18n/es/*.js), mêmes domaines et mêmes clés que le dictionnaire anglais (js/i18n/en.js). Chargé à la demande (voir i18n/boot.js). Traduction produite sans locuteur natif : À FAIRE RELIRE (docs/I18N.md). Les clés sont le FRANÇAIS, comme pour l'anglais. |

## `js/i18n/en/`

| Fichier | Rôle |
| --- | --- |
| `custom.js` | Dictionnaire anglais — personnalisation : atelier de voiture (lot 10), interface et caméras (lot 11), décors et scripts (lot 12), règles et mods (lot 13). |
| `data.js` | Dictionnaire anglais — les données du jeu : noms des circuits intégrés, libellés des commandes et des touches. |
| `editor.js` | Dictionnaire anglais — l'éditeur de circuits : barre d'outils, palette, options, niveau, sélection, prefabs, raccourcis, messages. |
| `hub.js` | Dictionnaire anglais — Race Hub (fiche d'un circuit), classement à onglets, favoris, course rapide (Trackigami Evolution, 0.9.26). |
| `legal.js` | Dictionnaire anglais — pages légales (0.12.4) : liens, case d'âge, export des données, rappel des règles. Les textes des pages elles-mêmes sont écrits dans les deux langues dans js/legal.js (ils ne passent pas par le dictionnaire). |
| `mechanics.js` | Dictionnaire anglais — les mécaniques de jeu (COMPLETE-007, js/mechanics.js) : carte « Nouveau », rappel en course, index du profil, et les leçons de l'Académie (js/academyMech.js). |
| `online.js` | Dictionnaire anglais — la vie autour de la course : Académie, récompenses, garage, communauté, multijoueur, erreurs du serveur. |
| `pieces.js` | Dictionnaire anglais — le catalogue de l'éditeur : pièces de piste, familles et caractéristiques, inspecteur, décorations. |
| `race.js` | Dictionnaire anglais — la course : messages au centre de l'écran, objectifs, carrière, arrivée, replay, caméras, décors, erreurs de circuit. |
| `shell.js` | Dictionnaire anglais — l'enveloppe du jeu : accueil, menus, profil, options, commandes, fenêtres communes. |
| `tracks.js` | Dictionnaire anglais — les descriptions des circuits intégrés (infobulles des cartes de la carrière). |

## `js/i18n/es/`

| Fichier | Rôle |
| --- | --- |
| `custom.js` | Dictionnaire « es » — domaine « custom » (COMPLETE-022) : mêmes clés que js/i18n/en/custom.js ; à FAIRE RELIRE par un locuteur natif. |
| `data.js` | Dictionnaire « es » — domaine « data » (COMPLETE-022) : mêmes clés que js/i18n/en/data.js ; à FAIRE RELIRE par un locuteur natif. |
| `editor.js` | Dictionnaire « es » — domaine « editor » (COMPLETE-022) : mêmes clés que js/i18n/en/editor.js ; à FAIRE RELIRE par un locuteur natif. |
| `hub.js` | Dictionnaire « es » — domaine « hub » (COMPLETE-022) : mêmes clés que js/i18n/en/hub.js ; à FAIRE RELIRE par un locuteur natif. |
| `legal.js` | Dictionnaire « es » — domaine « legal » (COMPLETE-022) : mêmes clés que js/i18n/en/legal.js ; à FAIRE RELIRE par un locuteur natif. |
| `mechanics.js` | Dictionnaire « es » — domaine « mechanics » (COMPLETE-022) : mêmes clés que js/i18n/en/mechanics.js ; à FAIRE RELIRE par un locuteur natif. |
| `online.js` | Dictionnaire « es » — domaine « online » (COMPLETE-022) : mêmes clés que js/i18n/en/online.js ; à FAIRE RELIRE par un locuteur natif. |
| `pieces.js` | Dictionnaire « es » — domaine « pieces » (COMPLETE-022) : mêmes clés que js/i18n/en/pieces.js ; à FAIRE RELIRE par un locuteur natif. |
| `race.js` | Dictionnaire « es » — domaine « race » (COMPLETE-022) : mêmes clés que js/i18n/en/race.js ; à FAIRE RELIRE par un locuteur natif. |
| `shell.js` | Dictionnaire « es » — domaine « shell » (COMPLETE-022) : mêmes clés que js/i18n/en/shell.js ; à FAIRE RELIRE par un locuteur natif. |
| `tracks.js` | Dictionnaire « es » — domaine « tracks » (COMPLETE-022) : mêmes clés que js/i18n/en/tracks.js ; à FAIRE RELIRE par un locuteur natif. |

## `js/inspector/`

| Fichier | Rôle |
| --- | --- |
| `bodies.js` | Contenu du panneau selon la sélection : pièce, pièce mobile, caractéristiques, couleurs, décoration. |
| `gizmo.js` | Manipulation directe dans la scène : mode (déplacer, tourner), poignées, flèche d'orientation, glisser. |
| `shared.js` | Éléments partagés par les familles de méthodes de Inspector (voir inspector.js). |
| `widgets.js` | Contrôles du panneau : nombres, curseurs, listes, cases à cocher, boutons de mode. |

## `js/net/`

| Fichier | Rôle |
| --- | --- |
| `bots.js` | Bots du multijoueur (0.32.0) : des voitures pilotées par le pilote automatique du jeu, pour avoir de la concurrence même à deux (ou seul). |
| `championship.js` | Championnat multijoueur (« manche ») : plusieurs circuits à la suite, des points par place, un classement général. Logique pure, sans réseau ni rendu : le salon (room.js) y range les résultats ; chaque joueur reçoit les mêmes temps, donc calcule le même classement. |
| `collide.js` | Collisions douces entre voitures (manche multijoueur, option « collisions ») : chaque voiture est une capsule à sa forme (0.33.0 ; un disque de rayon CAR_R quand son orientation est inconnue) ; deux voitures qui se chevauchent se repoussent, se freinent en se frottant, et un choc décentré les fait tourner. Aucun serveur, aucun arbitre : CHAQUE joueur applique SA moitié du choc à SA voiture, à partir de la position (interpolée) que l'autre affiche. Le résultat est symétrique à quelques centimètres près ; la variation de vitesse par pas est plafonnée (voir softCollide), une voiture qui vient d'apparaître (retour au checkpoint), qui a fini ou dont les paquets n'arrivent plus ne bouscule personne et n'est pas bousculée. |
| `directory.js` | Annuaire des salons PUBLICS : une liste de salons ouverts à tous, sans devoir échanger un code. |
| `gaps.js` | Écarts en secondes du classement en direct d'une manche (0.32.0) : « +1,8 s » plutôt qu'un pourcentage d'avancement. |
| `ice.js` | Serveurs ICE du multijoueur : STUN (gratuit) + relais TURN (réseaux fermés : entreprise, 4G à NAT symétrique), demandés à la fonction serveur « ice » (supabase/functions/ice) qui fabrique des identifiants à DURÉE LIMITÉE : rien de permanent n'est lisible dans le jeu. |
| `identity.js` | Identité d'un joueur dans une salle multijoueur (TECH-040 ; modèle de menaces : docs/MENACES-MULTIJOUEUR.md). Seulement l'API Web Crypto standard (ECDSA P-256 avec SHA-256, SHA-256) : aucune cryptographie maison, aucune dépendance. |
| `interp.js` | Tampon d'interpolation d'un joueur distant. |
| `progress.js` | Avancement d'une voiture sur le circuit (0 à 1) et grille de départ : sert au classement en direct d'une manche et à placer les voitures sans qu'elles se superposent au départ. Logique pure. |
| `resume.js` | Reconnexion au salon (Trackigami Evolution, E16, NET_VER 4). Une coupure (Wi-Fi qui saute, passage en 4G, onglet rechargé) ne fait plus sortir de la salle : - le joueur coupé retente de rejoindre le même canal, avec le MÊME identifiant, pendant RESUME_MS (délais croissants RETRY_MS) ; sa course continue chez lui pendant ce temps ; |
| `rollback.js` | PROTOTYPE de multijoueur à rollback (Trackigami Evolution, E18) : de vraies collisions déterministes entre 2 à 4 voitures. Hors interface : il n'est branché sur aucun écran, seulement mesuré (tools/bench-rollback.mjs) et testé (tools/test-rollback.mjs). Décision et mesures : docs/ROLLBACK.md. |
| `room.js` | Salon multijoueur : code à 6 caractères, liste des joueurs, choix du circuit, départ commun, résultats. |
| `signaling.js` | Signalisation du multijoueur : annuaire des joueurs d'une salle + relais des messages WebRTC (offres, réponses, ICE). |
| `snapshot.js` | Paquet d'état d'une voiture (multijoueur) : 40 octets, envoyé 20 fois par seconde sur le canal WebRTC « state ». |
| `transport.js` | Transport de jeu : WebRTC pair à pair en maillage complet (chaque joueur est relié directement à tous les autres). |

## `js/online/`

| Fichier | Rôle |
| --- | --- |
| `community.js` | Communauté 2 (Trackigami Evolution, E21) : le client des fonctions de supabase/etape13-communaute.sql. Commentaires, playlists, sélection, découverte au hasard, recommandations, statistiques de circuit (depuis run_stats), modes publiés. Tout passe par des fonctions de la base, qui vérifient les droits, le débit et la modération : ce module ne fait que les appeler et remettre en forme leurs réponses. |
| `moderation.js` | Modération (COMPLETE-004) : le client des fonctions de supabase/etape22-moderation.sql. Réservé aux modérateurs. |
| `officials.js` | Amorces officielles et rival juste devant (COMPLETE-010) : le client de supabase/etape23-amorces.sql. |

## `js/physics/`

| Fichier | Rôle |
| --- | --- |
| `contact.js` | Réponse d'un contact de paroi (bordure, mur, paroi d'un ruban) : UNE seule règle, partagée par le sol (walls.js) et les rubans (ribbon.js). |
| `obstacles.js` | Contacts de la voiture avec les obstacles (piques, balanciers, marteaux, murs coulissants, balayeurs, bumpers). |
| `profiles.js` | Profils physiques (Trackigami Evolution, E20) : Arcade, Classique, Simulation. Une règle du circuit (`pm`, table RULES de track.js) ou une catégorie de record (variante `pm-…`) : jamais un achat, jamais une amélioration. Classique est la physique de toujours : sans profil, specsOf renvoie null et la voiture lit SPECS tel quel (mêmes objets, mêmes nombres : l'empreinte ne change pas). |
| `real.js` | Physique « réaliste » — version d'ESSAI (V0 en 0.35.0, V0.1 en 0.36.0 ; docs/ANALYSE-PHYSIQUE.md). Seulement pour SENTIR la future physique : aucun record, aucun classement, aucun replay (la course est marquée non vérifiable), pas de calibrage des circuits, des médailles ni du pilote automatique. Un circuit peut être impossible à finir. |
| `ribbon.js` | Conduite sur les rubans 3D (loopings, vrilles, tubes, murs, plafond) : entrée, conduite, sortie et raccord d'un ruban à l'autre. |
| `specs.js` | Réglages des véhicules et des revêtements pour la physique (voiture, moto, bateau, deltaplane) : des nombres, aucune logique. |
| `walls.js` | Collisions de la voiture avec les murs (bordures), les toits de tunnel, les dalles et les limites du monde. |

## `js/physics/vehicles/`

| Fichier | Rôle |
| --- | --- |
| `boat2.js` | Bateau v2 (Trackigami Evolution, E20) : flottabilité, vagues, courants. En service seulement avec les modèles v2 (règle vm = 2 ou profil Simulation) et sur l'eau ; sinon le bateau est celui de toujours. |
| `glider2.js` | Deltaplane v2 (Trackigami Evolution, E20) : courants aériens et altitude. En service seulement avec les modèles v2 (règle vm = 2 ou profil Simulation) et en vol ; sinon le deltaplane est celui de toujours. |
| `moto2.js` | Moto v2 (Trackigami Evolution, E20) : inclinaison, transfert de masse, roue arrière, freins avant et arrière. En service seulement avec les modèles v2 (règle vm = 2 ou profil Simulation, physics/profiles.js) ; sinon la moto est celle de toujours (aucune de ces lignes ne s'exécute). |

## `js/race/`

| Fichier | Rôle |
| --- | --- |
| `camera.js` | Caméras de la course : poursuite, capot, TV et orbite des replays, coupures, champ de vision. |
| `finish.js` | Évènements de course (checkpoint, tour, arrivée), records, récompenses et écran de fin. |
| `ghosts.js` | Fantômes : record personnel enregistré, fantômes simulés (or, importé), orientation et affichage. |
| `mechanics.js` | Rappel discret des mécaniques en course (COMPLETE-007) : à l'approche de la PREMIÈRE pièce ou obstacle d'une mécanique que le joueur n'a encore jamais rencontrée en course, un court message de priorité « hint » (hudMessages.js : il ne coupe jamais un message en cours, un autre message le remplace) : « Nouveau · Verglas : peu d'adhérence… ». UNE seule fois par mécanique : une fois le message affiché, le niveau 2 est écrit dans le profil (mechanics.js : markMech) et la mécanique ne revient plus, dans aucune course ni sur aucun appareil (fusion = union). |
| `net.js` | Multijoueur dans la course : voitures des autres joueurs et envoi de l'état local. |
| `replayMode.js` | Mode replay : lecture à vitesse variable, pause, interface et fin du replay. |
| `scriptsRun.js` | Exécution des scripts de circuit (lot 12) pendant la course : voir js/scripts.js. Effets visuels et sonores seulement. Ces méthodes s'ajoutent au prototype de RaceSession. |
| `shared.js` | Éléments partagés par les familles de méthodes de RaceSession (voir race.js). |
| `training.js` | HUD d'entraînement (Trackigami Evolution, E5) : écart en direct contre une course de référence, mini-secteurs, vitesse maxi, forces g, courbes gaz / frein / vitesse, ligne de la référence et repères de ses freinages, dans la scène. Actif avec le profil de HUD « Entraînement » (hudProfile.js). Ne LIT que la course : rien ici ne touche à la physique, au chrono ni à l'enregistrement. |

## `js/scenery/`

| Fichier | Rôle |
| --- | --- |
| `decor.js` | Décors de chaque thème (désert, pôles, jungle, ville, îles, volcan, orbite, grottes, ciel, récif, usine) et terrain. |
| `pits.js` | Fosses du terrain (0.12.2) : une pièce qui plonge sous son niveau (vrille, tire-bouchon, looping double ou triple) posée trop bas dans un circuit d'avant l'interdiction (Track.inBounds) passait sous le sol. Le terrain est découpé autour de sa partie enterrée et une fosse (fond et parois) la laisse voir. Purement visuel : la physique n'a pas de terrain (le sol est à y = 0, la route est au-dessus). |
| `shared.js` | Éléments partagés par les familles de méthodes de Scenery (voir scenery.js). |

## `js/sim/`

| Fichier | Rôle |
| --- | --- |
| `env.js` | Environnements déterministes (Trackigami Evolution, E19) : PLUIE (la piste glisse un peu partout, des flaques glissent beaucoup), GIVRE (des plaques de verglas), RAFALES (le vent souffle par à-coups), et des conditions qui VARIENT au fil de la course (la pluie forcit et faiblit). Tout est tiré d'une GRAINE et du chrono de la course (en pas) : même graine = mêmes flaques au même endroit, mêmes rafales au même instant, pour tout le monde, dans les fantômes, les replays et la vérification serveur (ce module est dans sa fermeture : entiers et js/dmath.js seulement, aucune horloge, aucun hasard). |
| `logic.js` | Logique du circuit (Trackigami Evolution, E10) : des règles ÉVÉNEMENT → CONDITIONS → ACTIONS exécutées DANS la simulation, donc identiques en course, dans les fantômes, les replays et la vérification serveur (ce module est dans la fermeture de js/verify.js : aucune horloge, aucun hasard, aucune trigonométrie). Elles agissent sur les GROUPES de pièces et de décorations (E9) : montrer, cacher (une pièce cachée n'a plus de collision, comme une dalle de verre brisée), basculer ; et sur la gravité, des compteurs, et des effets visuels ou sonores (sans effet sur la course). |
| `params.js` | Paramètres de simulation d'un circuit (Trackigami Evolution, E8) : ce que la physique lit en plus du circuit lui-même. Additifs : à leur valeur par défaut (adhérence 100 %, pas de vent), la course est celle d'avant au bit près (l'empreinte des scénarios existants ne change pas ; la physique ne fait même pas la multiplication). Les valeurs viennent des règles du circuit (track.js, table RULES : grip, wind, windDir), qui entrent dans sa signature dès qu'elles ne sont plus par défaut. Dans la fermeture de la vérification serveur : dmath seulement. |

## `js/theater/`

| Fichier | Rôle |
| --- | --- |
| `cameras.js` | Caméras du Replay Theater (en plus des caméras de course, de la TV et de l'orbite) : « Libre » (glisser pour tourner autour de la voiture, molette pour s'approcher) et « Cinématique » (plans qui s'enchaînent : poursuite basse, travelling latéral, grue, poste TV). |
| `panel.js` | Interface du Replay Theater : barre de temps (repères de secteurs et d'incidents), commandes, légende des courses, et panneau d'analyse (trajectoires sur la carte du circuit, vitesses et écart le long du parcours, tableau des secteurs). Voir theater/session.js. |
| `session.js` | Replay Theater (Trackigami Evolution, E6) : le replay devient une salle d'analyse. Jusqu'à quatre courses sur la piste en même temps (la course regardée, rejouée EXACTEMENT par ses commandes, et jusqu'à trois à comparer : un autre record, le fantôme or, un fantôme en ligne), une barre de temps où l'on se déplace (en avant comme en arrière), les secteurs et les incidents marqués dessus, et un panneau d'analyse (trajectoires sur la carte, vitesses, écarts, secteurs). Construit SUR le mode replay de la course (même rendu, mêmes caméras, même export vidéo) : rien n'est dupliqué. |

## `js/track/`

| Fichier | Rôle |
| --- | --- |
| `edit.js` | Modifications du circuit : revêtements, options des pièces, mouvement, couleurs, décorations. |
| `shared.js` | Éléments partagés par les familles de méthodes de Track (voir track.js). |
| `surfaces.js` | Requêtes de surface pour la physique et la caméra : sol sous un point, plafond, pièces mobiles. |

## `js/ui/`

| Fichier | Rôle |
| --- | --- |
| `leaderboardPanel.js` | Classement à onglets (Race Hub, fenêtre « 🏆 ») : chaque onglet est un FOURNISSEUR de données enregistré ici. Un onglet dont le fournisseur n'est pas disponible n'est pas affiché (jamais d'onglet vide ou factice). Amis, Secteurs et Saison (E15) demandent les étapes SQL 9 à 11 : sans elles, l'onglet dit qu'elles manquent, il ne montre pas de faux classement. |
| `miniMap.js` | Mini-carte en course (0.15.0) : le circuit vu de dessus, nord en haut, avec la voiture du joueur, son fantôme et les adversaires. |
| `traceChart.js` | Petites courbes sur un canvas (HUD d'entraînement, Replay Theater) : une fenêtre glissante de N valeurs par série, dessinée sans allocation. |
| `trackMap.js` | Mini-carte d'un circuit, vue de dessus : un seul noyau de dessin pour les miniatures des cartes (editorTools.thumbnail) et la grande carte zoomable du Race Hub (createTrackMap). Marche pour TOUS les circuits, éditeur compris : elle dessine la ligne centrale de chaque pièce (centerlineWorld), pas track.path (qui n'existe que pour les circuits scriptés). |

## `supabase/functions/account-recovery/`

| Fichier | Rôle |
| --- | --- |
| `handler.js` | Trackigami : logique de la fonction serveur « account-recovery » (sans rien de propre à Deno : elle se teste sous Node, voir tools/test-recovery-handler.mjs). |
| `server.ts` | Trackigami : fonction serveur « account-recovery » (Supabase Edge Function, Deno) : récupérer un compte avec son code de secours (COMPLETE-003, décision D-6 : pas de courriel). |

## `supabase/functions/ice/`

| Fichier | Rôle |
| --- | --- |
| `handler.js` | Trackigami : logique de la fonction serveur « ice » (sans rien de propre à Deno : elle se teste sous Node, voir tools/test-ice.mjs). |
| `server.ts` | Trackigami : fonction serveur « ice » (Supabase Edge Function, Deno) : serveurs STUN + relais TURN à identifiants à durée limitée pour le multijoueur. |

## `supabase/functions/submit-score/`

| Fichier | Rôle |
| --- | --- |
| `handler.js` | Trackigami : logique de la fonction serveur « submit-score » (sans rien de propre à Deno : elle se teste sous Node, voir tools/test-submit-handler.mjs). |
| `server.ts` | Trackigami : fonction serveur « submit-score » (Supabase Edge Function, Deno). |
