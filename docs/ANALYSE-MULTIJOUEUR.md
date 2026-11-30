# Analyse complète du multijoueur (version 0.31.4)

> **Suite donnée en 0.32.0** (voir le [CHANGELOG](../CHANGELOG.md)) : pages « Jouer en ligne » et salon en trois colonnes, défaut 2.2 corrigé, bots, partie rapide,
> réglages de partie (places, salle fermée, délai de fin de manche), passer la main, exclure, messages rapides et journal, écarts en secondes, podium, bandeau
> « Revenir à la salle », corrections des salons publics (2.8). Restent ouverts : mesure réelle (étape 0), spectateur, vote du circuit, QR code, invitation d'amis,
> nouveaux modes, progression multijoueur, découpe de `room.js`.

Objectif de cette analyse : faire du multijoueur une **vraie page** du jeu, plus complète, plus agréable et plus fiable. Elle dit ce qui existe, ce qui est solide, ce qui ne l'est pas, puis propose un plan par étapes.

**Comment lire les affirmations.** Tout ce qui est écrit ici vient de la lecture du code et des documents du dépôt. Trois suites de tests réseau ont été lancées et passent (`test-net`, `test-manche`, `test-identite-salle`). Les tests en navigateur (Chromium) n'ont pas été lancés. Aucun essai sur de vraies machines n'a été fait. Quand un défaut est relevé à la lecture mais pas reproduit, c'est écrit.

---

## 1. Ce qu'est le multijoueur aujourd'hui

### 1.1 Les trois modes (au choix de l'hôte)

| Mode | Principe | Particularités |
| --- | --- | --- |
| **Course** | Un circuit, départ commun sur une grille, classement à l'arrivée | C'est un championnat d'une seule manche (`startCup` avec un seul circuit) ; revanche possible |
| **Championnat** | 2 à 6 manches, circuits tirés au sort du plus facile au plus dur, points 10-8-6-5-4-3-2-1 | Collisions douces en option, classement général, podium, revanche |
| **Course libre** | Même circuit, chacun à son rythme, en voitures fantômes | `R` pour rejouer tout de suite ; tableau des meilleurs temps ; aucune collision |

Jusqu'à 8 joueurs. On entre par un code de 6 caractères, un lien d'invitation (`#salle=CODE`) ou la liste des salons publics.

### 1.2 L'architecture réseau

- **Supabase Realtime** sert d'annuaire et de signalisation seulement (canal public `copytrack-room-CODE`, présence, offres WebRTC). Rien ne passe par lui pendant la course.
- **WebRTC pair à pair** en maillage porte tout le jeu : un canal rapide `state` (20 paquets de 40 octets par seconde) et un canal fiable `ctl` (circuit, départ, arrivée, championnat). Environ 0,8 Ko/s par liaison.
- **Relais TURN** via la fonction serveur `ice` (Cloudflare, identifiants d'une heure). Il est en place depuis le 20/11 d'après `docs/ANALYSE-FONCTIONNELLE.md`.
- **Pas de serveur de jeu.** Chaque joueur simule sa voiture et annonce son temps. Rien du multijoueur ne compte pour les records, pièces ou classements en ligne.
- **Identité et hôte** : chaque joueur prouve son identité par signature (ECDSA P-256) sur chaque liaison. L'hôte est le premier présent d'un ordre d'arrivée que chacun recalcule, et il passe au suivant si l'hôte tombe. Le modèle de menaces est dans `docs/MENACES-MULTIJOUEUR.md`.
- **Reconnexion** : une coupure garde la place 20 s, la course continue, l'état est renvoyé au retour.

### 1.3 Où est le code

| Rôle | Fichier | Lignes |
| --- | --- | --- |
| Salle : présence, liaisons, identité, élection de l'hôte, course libre, championnat | `js/net/room.js` | 1 345 |
| Salon, salons publics, tableau en course, panneau de manche (toute l'interface) | `js/app/multi.js` | 565 |
| Voitures distantes, collisions, avancement, envoi de l'état | `js/race/net.js`, `js/remoteCar.js`, `js/net/collide.js`, `js/net/interp.js` | ~560 |
| Signalisation, transport WebRTC, annuaire public, championnat (logique pure) | `js/net/signaling.js`, `transport.js`, `directory.js`, `championship.js` | ~900 |
| Tests dédiés | `tools/test-net.mjs`, `test-manche.mjs`, `fake-realtime.mjs`, `test-identite-salle.mjs`, `test-browser.mjs` (une partie) | ~3 000+ |

Au total, environ 3 900 lignes de code et 3 000 lignes de tests pour le seul multijoueur.

### 1.4 Ce qui est solide

- **Le réseau est très travaillé** : reconnexion, migration d'hôte, preuve d'identité, époque de lancement, résultats qui convergent après une coupure, bornage des messages reçus. Des dizaines de défauts (numérotés `TECH-0xx` dans l'audit) ont été trouvés, reproduits puis corrigés.
- **Les tests couvrent beaucoup** : banc simulé avec horloge virtuelle, faux Realtime, faux WebRTC, trois onglets réels en Chromium.
- **La sécurité est pensée et ses limites sont écrites** (adresses IP visibles des abonnés du canal, temps déclarés par chacun). Ce n'est pas un angle mort.
- **Les messages inconnus sont ignorés** (`default: break` dans `_onMessage`). On peut donc ajouter de nouveaux types de message sans casser les clients qui ne les connaissent pas.
- **Traduction** : français, anglais et espagnol marchent déjà pour les textes du multijoueur (textes dynamiques compris, par modèles à trous).

---

## 2. Les problèmes, du plus important au moins important

### 2.1 Il n'y a pas de page multijoueur

- Le menu a un panneau « Multijoueur » avec trois boutons : **Salons**, **Compétition**, **Amis**. Ils mènent à trois endroits sans rapport : une fenêtre modale, une autre fenêtre modale, un onglet du profil.
- « Salons » ouvre une **petite fenêtre** (code, Créer, Rejoindre, Salons publics, Fermer). Les salons publics sont une **seconde fenêtre** par-dessus.
- Le salon lui-même est une **fenêtre modale agrandie** (`ui.modal`, classe `mp-lobby-panel`, 1 080 px au plus).
- Les résultats de manche, le classement général et le podium sont un **panneau flottant** (`#mp-cup`), le classement en course un **encadré fixe** (`#mp-board`) qui ne reçoit aucun clic.
- La course libre n'a **ni écran de résultats ni podium** : seulement le tableau latéral.
- Quand on ferme la fenêtre du salon (Échap), on reste dans la salle sans aucun signe visible. Il faut rouvrir « Salons » pour y revenir.

C'est exactement ce que la feuille de route existante (`docs/ANALYSE-FONCTIONNELLE.md`) appelait « tout se passe dans des fenêtres ».

### 2.2 Un défaut probable dans le salon de l'hôte (relevé à la lecture, non reproduit)

Dans `multiLobby`, la fonction `render()` vide puis reconstruit tout le panneau de droite (`js/app/multi.js` lignes 277 et 340 : `modeRow.innerHTML = ''; trackRow.innerHTML = ''; pick.innerHTML = ''`). Pour l'hôte, cela recrée le champ « ID d'un circuit… » et les listes déroulantes. Or `render` est rappelé à **chaque** événement `members`, c'est-à-dire chaque fois qu'un joueur arrive, devient prêt, change de liaison ou se reconnecte.

Conséquence probable : si l'hôte est en train de taper un ID de circuit (ou a ouvert une liste) et qu'un invité clique « Je suis prêt », sa saisie disparaît. Le commentaire du code dit que l'hôte ne redessine pas ses réglages « sous ses doigts », mais seulement pour l'événement `rules`.

À reproduire avec deux onglets (`?net=local`) avant de le corriger. La vraie correction est de ne plus tout reconstruire (voir 4.2).

### 2.3 L'expérience en course est pauvre

- En championnat, l'avancement des autres est un **pourcentage**. Il n'y a pas d'écart en secondes avec le précédent ou le suivant.
- Aucune annonce de dépassement, pas de position affichée en grand en course libre.
- Une mini-carte existe pour le solo (`js/ui/miniMap.js`) ; rien n'indique que les adversaires y figurent (à vérifier).
- Après l'arrivée, pas de caméra spectateur : un joueur qui a fini ou qui arrive en cours de manche attend devant un panneau.
- Pas de podium en 3D, pas de meilleur tour, pas de comparaison des tracés (alors que le jeu sait déjà faire fantômes et Replay Theater).

### 2.4 Les outils sociaux et d'hôte manquent

Rien de tout cela n'existe dans le code (vérifié par recherche) : **exclure un joueur, passer la main, fermer la salle, limiter les places, vote du circuit, émotes ou messages rapides, QR code, inviter un ami depuis la liste d'amis, partie rapide, spectateur, voitures IA ou fantômes pour compléter**.

Le lobby n'affiche ni titre, ni niveau, ni fiche du joueur, alors que `js/app/playerCard.js` existe déjà.

### 2.5 Il n'y a aucune raison de revenir

La doc le dit : « pas de records, pièces, médailles ni classement en ligne en multijoueur ». Jouer à plusieurs ne fait gagner ni expérience, ni statistique, ni récompense, ni cote. Et la phase 3 de l'audit (`COMPLETE-010`) note que beaucoup de fonctions sociales paraissent **vides** quand il y a peu de joueurs. Le multijoueur est le cas extrême : une salle publique vide n'attire personne.

### 2.6 Rien n'a été observé sur de vrais réseaux

`supabase/MULTI.md` contient plusieurs listes « À vérifier sur de vraies machines » (jeton Realtime, battements, présence, coupures, hôte qui recharge, collisions à 30-150 ms…). Le texte dit lui-même qu'**aucune n'a été observée** : le banc `fake-realtime.mjs` est une modélisation. C'est le plus gros risque : les corrections s'accumulent sur un comportement jamais confronté à Supabase Realtime en vrai. Il n'y a pas non plus de mesure en production (type de liaison obtenu, taux d'échec, durée de connexion), donc impossible de savoir quelle part des joueurs voit « liaison impossible ».

### 2.7 `room.js` fait trop de choses

1 345 lignes pour six responsabilités : présence et liaisons, identité et preuve, élection de l'hôte, course libre, championnat, circuits transmis par morceaux. Chaque nouvelle fonction (exclusion, passage de main, vote, spectateur, chat) touchera ce fichier, avec un risque de régression sur la partie la plus délicate du jeu. La découpe est possible parce que la logique pure est déjà isolée (`championship.js`, `progress.js`, `collide.js`, `identity.js`).

### 2.8 Petits défauts d'interface (relevés à la lecture)

- **Salons publics** : une course à départ commun (« Course ») est annoncée « 🏆 championnat 1/1 », car la fiche ne distingue que `cup` et `free` (`describeRoom`). La liste n'indique ni le mode choisi au salon, ni si une course est en cours, ni le niveau de l'hôte, et n'offre ni tri ni filtre. Les salons d'une autre version sont masqués sans le dire.
- **Case « Salon public »** : elle est mémorisée d'une salle à l'autre (`_mpExtra.pub`). Un joueur qui a publié une salle puis en crée une autre la voit déjà cochée, donc visible de tous. À confirmer et à remettre à zéro à la création.
- **Accessibilité** : aucun `aria-live` dans `multi.js`. L'arrivée d'un joueur, un « prêt » ou la fin d'une manche ne sont pas annoncés aux lecteurs d'écran.
- **Le 9e joueur** n'est pas prévenu que la salle est pleine : il voit des joueurs « en connexion… » (limite déjà notée dans `MULTI.md`).
- **Quitter un championnat** coûte tous les points (c'est dit dans la fenêtre de confirmation), mais il n'y a pas de « laisser sa place à un autre » ni de « je reviens ».

---

## 3. État de la feuille de route déjà écrite

`docs/ANALYSE-FONCTIONNELLE.md` (section « Multijoueur ») liste 11 manques. Voici où ils en sont dans le code actuel.

| # | Manque annoncé | État |
| --- | --- | --- |
| 1 | Relais TURN | **Fait** (en service le 20/11) |
| 2 | Lien d'invitation, QR, inviter un ami | Lien et partage **faits** ; QR et invitation d'ami **absents** |
| 3 | Salon plein écran (voiture, prêt, aperçu, latence, titre, émotes) | **Partiel** : grande fenêtre, pastille de couleur (pas de voiture), prêt, aperçu 2D, latence ; ni titre ni émotes |
| 4 | Course simple à départ commun | **Fait** (mode « Course ») |
| 5 | En course : position, écart, mini-carte, dépassements | **Partiel** : position en championnat ; écart, mini-carte, dépassements absents |
| 6 | Après la course : podium 3D, revanche, circuit suivant voté, meilleur tour | Revanche **faite** (championnat et course) ; le reste **absent** |
| 7 | Partie rapide, IA ou fantômes pour compléter | **Absent** |
| 8 | Spectateur | **Absent** |
| 9 | Outils de l'hôte (exclure, passer la main, fermer, vote…) | **Absent** |
| 10 | Nouveaux modes (élimination, équipes, contre-la-montre en direct, poursuite) | **Absent** |
| 11 | Fiabilité : qualité de liaison avant course, tests par mode | **Partiel** : cause de « liaison impossible » expliquée, latence affichée, tests nombreux ; pas de mesure avant la course |

---

## 4. Proposition : une vraie page Multijoueur

### 4.1 Principe

Remplacer les fenêtres par un **écran** (`<section id="multi" class="screen">`, comme `race-hub`, `community` ou `profile`) ouvert par `showScreen('multi')`. Le code réseau (`room.js`) ne change pas pour cette étape : seule la couche d'interface est refaite.

### 4.2 Les quatre écrans

**A. Accueil « Jouer en ligne »** (remplace le panneau de menu et la petite fenêtre)

- Grosse action **Partie rapide** (rejoindre un salon public adapté, sinon en créer un).
- **Créer un salon** · **Rejoindre par code** (champ avec collage) · **Dernière salle** (reprise en un clic).
- **Salons publics en direct**, intégrés dans la page : mode réel, circuit, joueurs, état (au salon / en course), filtres, ping approximatif.
- **Amis en ligne** (inviter / rejoindre) et lien vers **Compétition** (duels, tournois). Les trois entrées actuelles se retrouvent au même endroit.
- **État de la connexion** : serveur de salons joignable ? relais disponible ? Un joueur sait avant de créer si cela va marcher.

**B. Salon plein écran**

- **Colonne joueurs** : voiture avec son apparence (miniature du garage), pseudo, niveau ou titre, prêt, ping, couronne de l'hôte, menu par joueur (fiche, ajouter en ami, et pour l'hôte : exclure, passer la main).
- **Colonne centrale** : mode, circuit avec aperçu, règles ; pour les invités, la même chose en lecture seule avec le **vote du circuit** parmi 3 propositions.
- **Colonne droite** : invitation (lien, QR, amis), **émotes et messages rapides** (« GG », « Encore ! »), journal des événements (qui arrive, qui part, nouvel hôte).
- **Barre du bas fixe** : Prêt / Lancer / Quitter, avec le décompte « 3 / 5 prêts ».
- Un **bandeau sur le menu principal** quand on est dans une salle (« Salle K7M2QX · 3 joueurs — Revenir »).
- **Mise à jour par morceaux** (liste des joueurs repérée par identifiant) pour que rien ne se vide sous les doigts de l'hôte : c'est la vraie réponse au défaut 2.2.

**C. En course** (le jeu garde son HUD, avec en plus)

- Position en grand (1ᵉʳ / 4), **écart en secondes** avec le précédent et le suivant, **points des adversaires sur la mini-carte**, annonces de dépassement, mini-liste des joueurs.
- **Spectateur** pour ceux qui ont fini ou arrivent en cours de manche : caméra sur le premier, changement de joueur.

**D. Page de résultats** (remplace `#mp-cup`)

- Podium (3D si possible), tableau complet avec **meilleur tour**, écarts, points gagnés.
- **Revanche** et **circuit suivant** votés, retour au salon, partage du résultat.
- Valable pour les trois modes (la course libre en a enfin un).
- Un résultat qui alimente la progression (voir 4.4).

### 4.3 Côté code

- Nouveau `js/app/multiPage.js` pour la page, avec un petit rendu piloté par l'état de la salle (événements déjà émis par `Room`). Les autres fichiers (`multi.js`) gardent la logique de lancement de course et sont allégés.
- Le HTML, le CSS (`.mp-*` existent déjà : 64 règles) et les traductions suivent la convention du jeu : texte français comme clé, pas de refonte de l'i18n.
- Les tests d'interface se branchent sur `test-browser.mjs` (trois onglets, `?net=local`), qui couvre déjà le salon.

### 4.4 Ce qui donnerait envie de revenir

- **Progression multijoueur** : expérience, statistiques (courses, victoires, podiums), titres et succès propres au multijoueur. Pas besoin de vérification serveur pour de la simple progression locale, mais les récompenses ne doivent rien changer aux performances (règle déjà posée pour la personnalisation).
- **Partie rapide qui démarre toujours** : compléter avec des **fantômes officiels** (`js/online/officials.js`, déjà utilisés pour les duels contre pilote automatique) quand il y a peu de monde.
- **Nouveaux modes** une fois la page stable : contre-la-montre en direct (N minutes), élimination, équipes.
- Option plus lourde : envoyer le fantôme de chaque manche au serveur, qui sait déjà rejouer et vérifier un temps (`submit-score`), pour avoir un jour des résultats multijoueur **vérifiés**. À ne décider qu'après mesure de la fréquentation.

---

## 5. Plan par étapes

Tailles : **S** = quelques heures à une journée, **M** = quelques jours, **L** = une à deux semaines. Estimations indicatives.

| Étape | Contenu | Taille | Dépendances / risques |
| --- | --- | --- | --- |
| **0. Vérifier et mesurer** | Dérouler les listes « à vérifier » de `MULTI.md` sur 2-3 appareils et réseaux ; ajouter une mesure anonyme (type de liaison obtenu : direct ou relais, délai d'ouverture, causes d'échec) via la télémétrie existante (`supabase/TELEMETRIE.md`) ; reproduire puis corriger le défaut 2.2 | S à M | Il faut de vrais appareils (humains) ; la mesure doit rester dans les règles de confidentialité |
| **1. La page** | Écrans A et B (accueil, salon plein écran, salons publics intégrés, bandeau « revenir ») ; corrections 2.8 | L | Aucun changement de protocole : risque faible pour le réseau, surtout du travail d'interface et de tests |
| **2. Course et résultats** | Écrans C et D : écarts, mini-carte, dépassements, spectateur, page de résultats, revanche et vote du circuit pour tous les modes | M à L | Le vote et la revanche ajoutent des messages (voir ci-dessous) |
| **3. Outils d'hôte et social** | Exclusion, passage de main, fermeture, places max, émotes, invitation d'amis, QR | M | Nouveaux messages ; l'exclusion a des limites (voir ci-dessous) |
| **4. Retenir les joueurs** | Progression multijoueur, partie rapide avec fantômes, nouveaux modes | L | Dépend de la fréquentation mesurée à l'étape 0 |
| **5. Découper `room.js`** | Présence et liaisons / identité et hôte / course libre / championnat, sans changer le comportement | M | À faire **avant** ou **pendant** l'étape 3 ; les tests existants servent de filet |

Ordre conseillé : 0 → 1 → 5 (en parallèle de 3) → 2 → 3 → 4. L'étape 0 est courte mais change la façon de décider tout le reste.

### Points d'attention techniques

- **Nouveaux messages** (vote, émotes, exclusion, passage de main) : les anciens clients les ignorent, donc pas besoin d'incrémenter `NET_VER` pour de l'additif, à condition qu'ils ne changent le sens d'aucun message existant. À valider par les tests de version.
- **Exclure un joueur en pair à pair** : chaque client honnête ferme sa liaison avec lui et ignore ses messages, mais un client modifié ne peut pas être forcé. C'est un confort pour les parties entre amis, pas une protection.
- **Messages libres** : à éviter au début. Des émotes préenregistrées n'ouvrent aucune question de modération ; un champ de saisie obligerait à filtrer les messages comme les pseudos.
- **Canal public** : tant que les salons sont publics et nombreux, le canal Realtime reste lisible par n'importe qui (décision D-3 déjà écrite). À rouvrir si les salons publics se multiplient.

---

## 6. Questions qui orientent la suite

1. **Priorité** : la page d'abord (étapes 0 à 2), ou les nouveaux modes et la progression (étape 4) avant ?
2. **Pseudos et messages** : émotes préenregistrées seulement, ou aussi du texte libre (avec filtre) ?
3. **Récompenses** : le multijoueur doit-il donner de l'expérience et des titres, avec le risque de tricherie sur des temps non vérifiés ?
4. **Public visé** : surtout des parties entre amis (lien, QR, invitations d'amis) ou des salons ouverts à des inconnus (partie rapide, modération) ? Cela change beaucoup les étapes 3 et 4.
5. **Appareils** : peut-on compter sur deux ou trois personnes pour essayer les étapes 0 et 1 sur de vrais réseaux ?
