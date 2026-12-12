# Analyse de Trackigami — état des lieux en bêta 0.36.0 (12 décembre 2026)

But : faire le point sur **tout le projet** tel qu'il est aujourd'hui, d'un seul document. On y trouve ce qui existe, ce qui est solide, ce qui ne va pas, et ce qu'il faudrait faire ensuite, dans l'ordre.
**Ce document ne modifie rien** : aucun fichier du jeu, des outils ou de la configuration n'a été touché.

**Comment lire les affirmations.** Trois sources :

- la lecture du dépôt, au commit `4daa382` (`main`, 0.36.0, `PHYS_VER` 39, `NET_VER` 8) ;
- des commandes lancées dans un conteneur Linux : `npm test`, comptages ;
- l'API GitHub, en lecture seule : historique des workflows et journaux des tâches. Deux requêtes HTTP sur le site publié complètent.

« **Constaté** » veut dire observé ici. « **Lu** » veut dire tiré du code ou d'un document, sans reproduction. Rien n'a été essayé sur Supabase, sur un vrai téléphone ou par un joueur humain.

---

## 1. En bref

- **Le jeu est complet et techniquement très mûr pour une bêta.** On y trouve :
  - 84 circuits, une carrière, l'Académie, le défi du jour et les saisons ;
  - un éditeur très riche, le Replay Theater, la communauté et la compétition asynchrone ;
  - un multijoueur pair à pair avec bots, et trois langues.
- Le cœur technique est remarquable. La physique est déterministe au bit près sur trois moteurs JavaScript, et chaque record est rejoué par le serveur. Le corpus de compatibilité et l'empreinte de 230 scénarios gardent l'existant.
- **Le principal manque n'est pas technique : aucun humain n'a validé le jeu.** `docs/temps-humains.json` est vide pour les 84 circuits, et aucun circuit ne porte `medalsBy: 'humain'`. Toutes les médailles viennent du pilote automatique. Le protocole d'essais (`docs/ESSAIS.md`) est prêt depuis la 0.18, mais il n'a pas servi.
- **L'exploitation a des trous visibles aujourd'hui** (constaté, section 4) :
  - la surveillance quotidienne échoue chaque jour depuis le 2 décembre, et le message d'invitation des testeurs pointe vers une adresse qui renvoie 404. Ces deux défauts ont la même cause : le dépôt a été renommé de *Copytrack* en *Trackigami*, et l'ancienne adresse du site est restée ;
  - le dernier déploiement ordonné a échoué sur deux tests navigateur instables (délais dépassés), et le site est toujours publié « depuis une branche ».
- **La suite de tests a un test qui dépend de la date** (`test-hub.mjs`, catégorie de saison) : il échoue cette semaine sans aucune modification du code (section 4.4).
- **Le prochain grand chantier est la physique réaliste** (essai V0.1 en 0.36.0). C'est un projet de la taille du jeu entier (`docs/ANALYSE-PHYSIQUE.md`). Ses décisions de cadrage (section 8 de ce document-là) ne sont toujours pas prises.
- **Recommandation** : avant d'engager la refonte de la physique, **réparer l'exploitation** (une demi-journée), **mener une vraie campagne d'essais humains** sur la physique actuelle, et **prendre les sept décisions** de la refonte. Le détail est en section 7.

---

## 2. Le projet en chiffres

| Élément | Mesure |
| --- | --- |
| Version | bêta 0.36.0 ; `PHYS_VER` 39 ; `NET_VER` 8 |
| Historique | 354 commits du 14 novembre au 1er décembre 2026, 121 demandes de fusion, 2 609 lignes de CHANGELOG |
| Code du jeu (`js/`, sans `vendor/`) | 270 fichiers, ≈ 56 000 lignes |
| CSS | 1 fichier, 2 167 lignes |
| Outils et tests (`tools/`) | 188 fichiers `test-*.mjs`, ≈ 48 000 lignes (presque autant que le jeu) |
| Base de données | 24 étapes SQL (`supabase/etape*.sql`), ≈ 3 800 lignes ; 3 fonctions serveur (`submit-score`, `ice`, `account-recovery`) |
| Documentation | ≈ 15 800 lignes de Markdown : README, CHANGELOG, 31 fichiers dans `docs/`, 7 dans `docs/audit/`, 6 dans `docs/comprendre/`, 4 dans `supabase/` ; plus le wiki généré |
| Contenu | 84 circuits, 12 décors, 14 chapitres (dont 3 bonus), ≈ 446 types de pièces, 4 véhicules, 36 mécaniques |
| Langues | français (source), anglais, espagnol (11 dictionnaires chacune) |
| Dépendances | aucune à l'exécution sauf three.js inclus (`js/vendor/`) ; pas de compilation ; ESLint et Deno à la volée par `npx` pour les contrôles |

Les plus gros fichiers du jeu, à surveiller pour la lisibilité :

| Fichier | Lignes |
| --- | --- |
| `js/net/room.js` | 1 518 |
| `js/editor/palette.js` | 1 249 |
| `js/track.js` | 1 220 |
| `js/trackGeometry.js` | 1 183 |
| `js/tracks.js` | 1 155 |
| `js/pieces.js` | 980 |
| `js/physics.js` | 873 |
| `js/app/multi.js` | 872 |

`room.js` est passé de 1 345 à 1 518 lignes depuis l'analyse du multijoueur, qui en recommandait déjà la découpe.

---

## 3. Architecture, en une page

La référence est [ARCHITECTURE.md](ARCHITECTURE.md) (l'index des fichiers : [MODULES.md](MODULES.md)). L'essentiel :

1. **Site statique** (HTML + modules ES + three.js), installable et jouable hors ligne (`sw.js`, généré). Le backend est Supabase : REST, authentification, Realtime pour la signalisation, PostgreSQL avec RLS, et fonctions Deno.
2. **Noyau de simulation sans rendu ni DOM**, le même partout : navigateur, Node (outils) et Deno (serveur). Il fait un pas fixe de 1/120 s et n'utilise que `+ − × ÷ √` (`js/dmath.js`). ESLint et `test-determinisme` gardent cette règle.
3. **Une course = ses commandes.** Replays, fantômes, codes `SHG1:` et vérification serveur ne sont que des rejeux. `PHYS_VER` lie tout ce qui dépend de la physique.
4. **Ajouts « derrière une donnée »** : une nouvelle mécanique n'a d'effet que si le circuit la demande. L'empreinte des anciens scénarios ne bouge pas, et `PHYS_VER` non plus. C'est ce qui a permis 30 versions sans casser les records.
5. **Grosses classes découpées en familles de méthodes** (`Object.assign(Classe.prototype, …)`), rangées dans des dossiers de même nom.
6. **Multijoueur** : WebRTC en maillage, Realtime pour se trouver, TURN par la fonction `ice`. Il n'y a pas de serveur de jeu. L'identité de salle est prouvée par ECDSA. Les bots sont calculés de façon identique chez chaque joueur. Rien du multijoueur ne compte pour les classements.
7. **Physique réaliste (essai)** : `js/physics/real.js` (312 lignes) vit **à côté** de la physique officielle. Elle est jamais enregistrée, en solo seulement, et l'ancienne physique reprend la main sur les rubans, les murs et les véhicules spéciaux.

Ces choix sont cohérents entre eux et bien documentés. Le point le plus fort du projet, c'est l'équité vérifiable : un temps n'est accepté que si le serveur le recalcule.

---

## 4. État de santé (constaté le 12 décembre 2026)

### 4.1 Tests

| Contrôle | Résultat |
| --- | --- |
| `npm test` (local, ce conteneur, 12 décembre) | **168 fichiers, 2 554 vérifications réussies, 1 échec** (`test-hub.mjs`), 149 s : voir 4.4 |
| CI `tests` sur `main`, dernier passage (1er décembre) | **succès** |
| CI `tests` rejouée par le déploiement du 1er décembre (run `46621091651`) | **échec** de la tâche `browser`, donc de `gate` ; `test`, `sql`, `deno` et `moteurs` sont verts |

Deux tests navigateur ont échoué au déploiement, tous deux par **délai dépassé** (30 s) :

- « multijoueur (TECH-010, TECH-040) : l'hôte recharge sa page… » (`page.goto: Timeout`) ;
- « parcours complet au tactile… » (`locator.tap: Timeout`).

Les mêmes tests passaient sur le push de `main` le même jour. C'est le comportement d'un **test instable**, pas d'une régression. Le CHANGELOG (0.31.x) signalait déjà `test-manche` / TECH-010 comme instable : « environ 1 fois sur 10 », cause non trouvée dans `js/net/room.js` (`_onLink` / `_onHi` / `_onHello`). La tâche navigateur prend 35 à 45 minutes, avec une limite relevée à 60 minutes en 0.31.4.

**Conséquence** : le déploiement ordonné (tests → fonctions → empreinte → site) est **bloqué par une instabilité connue**. Un test instable sur le chemin de la production finit toujours par être contourné.

### 4.2 Production

| Point | Constat |
| --- | --- |
| Site publié | `https://lucjules.github.io/Trackigami/` répond **200** et sert la **0.36.0** (`js/version.js`) |
| Ancienne adresse | `https://lucjules.github.io/Copytrack/` répond **404** |
| Mode de publication | encore **« depuis une branche »** (workflow `pages build and deployment`, succès le 1er décembre). L'étape 5 de [DEPLOIEMENT.md](DEPLOIEMENT.md) (« Ordonner le site ») n'est donc pas faite : le site et la fonction `submit-score` ne sont **pas** déployés dans l'ordre. Sans danger tant que `PHYS_VER` ne change pas (39 en base comme dans le dépôt). |
| Surveillance (`surveillance.yml`, chaque jour) | **échec quotidien depuis le 2 décembre** : `ALERTE site https://lucjules.github.io/Copytrack/ : 404`. Tout le reste est « ok » : `submit-score` répond 200 en physique 39, 0 erreur de jeu sur 24 h, purge nocturne faite, physique en base = dépôt. |
| Sauvegarde hebdomadaire | succès (7 décembre) |
| Vérification de la base | ignorée (variable `VERIFIER_BASE` non posée : facultatif) |
| Activité réelle (relevée par la surveillance) | 1 temps et 1 partie sur 24 h, 1 nouveau pilote sur 7 jours, 22 circuits publiés, 0 avis de testeur |

**L'alerte est fausse, mais elle masque tout.** Le site fonctionne : seule l'adresse surveillée est périmée (`tools/surveillance.mjs`, ligne 14). Comme le workflow est rouge chaque jour, une vraie panne passerait inaperçue.

### 4.3 Restes du renommage *Copytrack* → *Trackigami*

| Endroit | Effet | Gravité |
| --- | --- | --- |
| `tools/surveillance.mjs` : `SITE` par défaut | fausse alerte quotidienne (4.2) | **haute** |
| `docs/ESSAIS.md` ligne 95 : message d'invitation des testeurs | **le lien envoyé aux testeurs mène à une page 404** | **haute** (bloque la campagne d'essais) |
| `docs/EXPLOITATION.md` ligne 10 | adresse du site fausse dans la fiche d'exploitation | moyenne |
| `js/config.js` : `legal.source` = `github.com/lucjules/Copytrack` | probablement redirigé par GitHub ; à corriger pour ne pas en dépendre | basse |
| `js/tracks.js` : `BUILTIN_AUTHOR = 'Copytrack'` | nom d'auteur des circuits officiels. **Ne pas changer sans vérifier** qu'il n'entre ni dans la signature ni dans la clé des circuits (RISK-001 : changer une clé fait perdre la progression) | à étudier |
| `package.json` `name`, préfixes `copytrack-…` (cache, canal Realtime, `window.copytrack`, `COPYTRACK_CONFIG`) | invisibles du joueur ; le canal Realtime et le cache changeraient le protocole et le hors-ligne | aucune (laisser) |

### 4.4 `npm test` dans ce conteneur

**Constaté : 1 échec, qui dépend de la date du jour.** Le test `tools/test-hub.mjs`, « catégories proposées… » (ligne 182), attend pour le circuit `eclats` une liste fixe de catégories. Or `hubCategories` (`js/trackDescriptor.js`, ligne 192) ajoute en tête la catégorie de la **saison de la semaine** (`sea-N`) quand le circuit en fait partie, d'après `seasonOf()`, c'est-à-dire l'horloge réelle. Le 12 décembre 2026, `eclats` est dans la saison 5 : la liste commence par `sea-5`, et le test échoue.

- Ce n'est **pas un défaut du jeu** : la catégorie de saison est voulue (E15).
- C'est un **test qui dépend de l'horloge**. Il passe ou échoue selon la semaine. La CI du 1er décembre était verte, et le prochain push sur `main` pendant une semaine où `eclats` est en saison sera rouge sans aucune modification.
- Correction attendue (dans le test seulement) : fixer la date, ou retirer les `sea-…` avant la comparaison. Le reste du projet suit déjà cette règle : le défi du jour est testé à date fixe (`dailyChallenge('2026-03-14')`), et les saisons sont figées par `test-saisons-figees`.

Une même règle mérite d'être vérifiée dans toute la suite : **aucun test ne doit lire l'horloge réelle sans la fixer**.

---

## 5. Ce qui est solide (à préserver)

- **L'équité.** Physique déterministe, rejeu serveur de chaque temps, et rien d'achetable qui rende plus rapide. Les profils, les aides et la physique réaliste ont chacun leur catégorie de record ou ne sont pas enregistrés.
- **La discipline de compatibilité** :
  - l'empreinte de 230 scénarios sous Node, Deno et Chromium ;
  - le corpus `tools/compat/corpus.json` (clés, codes de tous formats, temps exacts) ;
  - les saisons figées ;
  - un test qui garde l'accord entre `VERSION` et `package.json` ;
  - `check-generated` pour `sw.js` et le wiki.
- **La culture de la preuve.** Le vocabulaire CONFIRMÉ / CORRIGÉ / TESTÉ / VALIDÉ, un test « rouge avant » pour chaque correctif, et les limites écrites (« non testable ici »). Les audits (`docs/audit/`) sont exhaustifs et chaque problème a son identifiant stable.
- **L'outillage d'analyse** : laboratoire de comparaison, Replay Theater, coach chiffré, `tools/sim.mjs`, `golden.mjs`, `medals.mjs`.
- **Le respect du joueur** : cosmétiques seulement, statistiques avec accord, export des données, hors ligne, accessibilité (animations réduites, clavier, manette, tactile).
- **La documentation** : rare à ce niveau pour un projet de cette taille. Le README seul décrit tout le jeu.

---

## 6. Faiblesses et risques

Classés du plus important au moins important.

### 6.1 Aucune validation humaine (risque produit majeur)

Plusieurs choses n'ont jamais été jouées ni réglées à la main :

- les médailles des 84 circuits ;
- le rythme des fantômes ;
- la difficulté de la carrière ;
- les leçons de l'Académie ;
- le ressenti des lois de conduite depuis `PHYS_VER` 36.

Tout a été vérifié par le pilote automatique, qui prouve qu'un circuit est **faisable**, pas qu'il est **agréable** ni bien dosé. L'activité mesurée en production est quasi nulle (1 partie par jour, 0 avis de testeur), alors que le jeu dispose déjà d'un formulaire d'avis en jeu (0.13.0).

La refonte de la physique va justement **jeter** une partie de ce réglage. Mieux vaut donc savoir maintenant ce que les joueurs aiment dans la physique actuelle, pour savoir quoi garder.

### 6.2 Exploitation fragile (section 4)

Surveillance rouge en permanence, déploiement ordonné jamais en service, test instable sur le chemin de la production. Rien de grave **aujourd'hui** : `PHYS_VER` est stable et le site sert la bonne version. Mais le jour où la physique change, la procédure qui protège les joueurs (fonction avant site) ne fonctionnera pas.

### 6.3 Un chantier de physique sans cadre

La 0.35 et la 0.36 ajoutent une physique réaliste « pour sentir », sans les décisions de la section 8 de `ANALYSE-PHYSIQUE.md` :

- coexistence ou remplacement ;
- sort des records ;
- degré de réalisme et aides ;
- gravité de 19 m/s² ou de 9,8 m/s² ;
- contrôle en l'air ;
- circuits de la communauté ;
- moteur maison ou tiers.

Le budget processeur de `submit-score` n'est pas mesuré non plus. Les itérations V0 → V0.1 règlent déjà des paramètres (pneus de F1, centre de gravité) **avant** d'avoir des cibles chiffrées (phase 0 du plan). Le risque : régler à l'oreille un moteur dont l'architecture pourrait encore changer. Exemples : le sous-pas pour le serveur, ou le déterminisme, absent de la V0.

Point positif : l'essai est bien isolé (jamais enregistré, solo seulement, empreinte inchangée). Il ne menace pas l'existant.

### 6.4 Multijoueur : instable aux bords, et peu utilisé

L'architecture est sérieuse (identité, migration d'hôte, reconnexion), et la 0.32 → 0.34 l'a beaucoup enrichie : pages dédiées, bots, vote, salons publics. Mais :

- l'instabilité TECH-010 (preuve d'identité perdue à la reconnexion) n'a toujours pas de cause ;
- **aucun essai entre vraies machines** n'est documenté (étape 0 de `ANALYSE-MULTIJOUEUR.md`, « mesure réelle ») ;
- `room.js` grossit (1 518 lignes) ;
- les adresses IP restent visibles des abonnés du canal (limite connue, `MENACES-MULTIJOUEUR.md`) ;
- les temps de manche sont déclarés par chaque joueur, ce qui est acceptable puisque rien ne compte pour les classements.

### 6.5 Dette documentaire : beaucoup de documents, dont une partie périmée

La documentation est un point fort, mais son volume (≈ 15 800 lignes) a un coût : plusieurs documents décrivent un état ancien sans le dire.

| Document | Version décrite | Remarque |
| --- | --- | --- |
| `docs/PLAN-FINALISATION.md` | 0.9.46 → 0.9.53, branche `claude/practical-dirac-vtqom0` | chantier terminé depuis longtemps ; « Pour reprendre » envoie sur une branche morte |
| `docs/ANALYSE-FONCTIONNELLE.md` | 0.13.0 (dernières mentions : 0.15.0) | beaucoup de manques listés ont été faits depuis |
| `docs/PLATEFORMES.md` | 0.12.6 | cibles de la 1.0 non revues |
| `docs/AUDIT-0.9.59.md`, `AUDIT-EXPERIENCE-0.9.59.md`, `AUDIT-PHASE1…5` | 0.9.59 – 0.9.64 | historiques, utiles comme archives |
| `docs/audit/AUDIT_COMPLET.md` | 0.16.0 | référence des identifiants ; **l'état de chaque entrée n'y est pas tenu à jour** |
| `docs/audit/RECETTE-STABILISATION.md` | 0.16.19 | REC-015 (`sw.js`) est réglé de fait (CI verte), mais le document ne le dit pas |
| `docs/TESTS.md` | 0.31.3 | la liste des scripts navigateur a grandi depuis (25 scripts dans `test:browser`) |
| `docs/I18N.md` | 0.29.0 | — |
| `docs/LOIS-PHYSIQUE.md` | `PHYS_VER` 36 à 38 | la physique est en 39 (changements de contact, sans changement de loi d'après le CHANGELOG) |
| `docs/ARCHITECTURE.md` | à jour sur l'essentiel | une phrase dit encore `NET_VER` 5 (§ multijoueur), on est en 8 |

**Suivi des identifiants d'audit.** Sur les 134 identifiants de `AUDIT_COMPLET.md`, 10 n'apparaissent nulle part dans le CHANGELOG : TECH-019, 061, 064, 067 à 073. Ce sont des P2/P3 du lot 10 « petits défauts visibles ». Parmi eux, **TECH-019** (dalle de verre brisée de nouveau visible alors qu'elle n'a plus de collision, P2, confirmé) est le seul qui touche le gameplay. On ne sait pas, sans relire le code, s'ils sont corrigés sans mention ou toujours ouverts : c'est le signe qu'il manque un **tableau d'état** des identifiants.

### 6.6 Traductions non relues

L'anglais et l'espagnol sont complets en couverture, avec des tests qui le vérifient. Mais le CHANGELOG répète à chaque version « **à faire relire par un locuteur natif** ». Aucune relecture n'est attestée.

### 6.7 Points légaux et de contact

`js/config.js` : `legal.contact` est **vide**. Les pages légales renvoient vers la page du projet, et `tools/test-legal.mjs` le signale. Pour un jeu avec comptes, données personnelles (RGPD) et contenu publié par des joueurs, une adresse de contact dédiée est attendue avant une 1.0 publique.

### 6.8 Taille et couplage de l'interface

L'application (`js/main.js` + `js/app/`, `race/`, `editor/`) est structurée en familles de méthodes, ce qui découpe les fichiers sans découper les responsabilités : `this` reste une seule grosse instance. Ce n'est pas un problème aujourd'hui, grâce à des tests très denses. Mais cela rendra plus coûteux le branchement d'une seconde physique dans `RaceSession` (rubans, véhicules, caméra, bots), qui est la suite logique de la V0.

---

## 7. Recommandations, dans l'ordre

### Étape 1 — Remettre l'exploitation au vert (≈ une demi-journée, sans risque)

1. Corriger l'adresse du site dans `tools/surveillance.mjs`, `docs/ESSAIS.md` et `docs/EXPLOITATION.md` (`/Trackigami/`), et `legal.source` dans `js/config.js`. Ou poser la variable `SITE_URL` du workflow, mais la valeur par défaut doit être juste.
2. Vérifier que `BUILTIN_AUTHOR` n'entre pas dans les clés. Si c'est le cas, le laisser et le noter.
3. Rendre le déploiement possible malgré TECH-010. Deux voies :
   - soit trouver la cause de la preuve perdue (`room.js`), ce qui est la bonne solution ;
   - soit, en attendant, **mettre en quarantaine documentée** les deux tests instables hors de la barrière du déploiement. Ils resteraient lancés et signalés, mais ne bloqueraient plus. Décision du propriétaire, puisque la règle du projet est « aucun test désactivé ».
4. Rendre `test-hub.mjs` indépendant de la date (section 4.4), et chercher les autres tests qui lisent l'horloge réelle.
5. Faire les étapes 4 et 5 de [DEPLOIEMENT.md](DEPLOIEMENT.md) (Pages par Actions), **avant** tout changement de `PHYS_VER`.

### Étape 2 — Une vraie campagne d'essais humains (avant la refonte de la physique)

1. Lancer [ESSAIS.md](ESSAIS.md) avec le lien corrigé : 5 à 10 joueurs, la fiche [FICHE-ESSAI.md](FICHE-ESSAI.md) et l'avis en jeu.
2. Remplir `docs/temps-humains.json` et passer les circuits concernés en `medalsBy: 'humain'`.
3. Ajouter une ou deux questions sur la conduite : qu'aime-t-on dans la physique actuelle ? Faire essayer la physique réaliste aux mêmes joueurs. Ce sont **les données qui manquent** pour trancher les décisions de la refonte.
4. Dans la même campagne, faire relire l'anglais et l'espagnol par des locuteurs natifs, si possible.

### Étape 3 — Cadrer la refonte de la physique

1. Prendre les **sept décisions** de `ANALYSE-PHYSIQUE.md` §8, éclairées par l'étape 2. Les écrire dans ce document-là.
2. Mesurer le budget processeur de `submit-score` (phase 0) **avant** de fixer le sous-pas et la complexité du pneu.
3. Écrire les cibles chiffrées (0-100 km/h, freinage, accélération latérale, sauts) et un banc qui les mesure. Les V0.x suivantes se règlent alors contre ces cibles, pas au ressenti seul.
4. Rendre la V0 déterministe tôt (`dmath`, empreinte dédiée). C'est la contrainte qui coûte le plus à ajouter tard.
5. Inventorier les circuits officiels les plus dépendants de la physique actuelle (gravité de 19 m/s², vitesses minimales des loopings) pour chiffrer la phase 7.

### Étape 4 — Remettre la documentation en ordre (en continu)

1. Créer un **tableau d'état unique** des identifiants (TECH, GAME, COMPLETE, DOC, RISK, REC) : identifiant, priorité, état (ouvert / corrigé en x.y.z / abandonné), preuve. Il pourrait être généré depuis le CHANGELOG et contrôlé par `check-docs`. Commencer par trancher les 10 identifiants sans mention, dont TECH-019.
2. Ajouter en tête des documents historiques un bandeau du type : « Archive : décrit la 0.9.59 ; état actuel : voir … ». Ou les ranger dans `docs/archives/`.
3. Mettre à jour `TESTS.md`, `I18N.md`, `PLATEFORMES.md` et la phrase `NET_VER` 5 d'`ARCHITECTURE.md`.
4. Fermer `PLAN-FINALISATION.md` (chantier terminé en 0.9.53).

### Étape 5 — Multijoueur (après l'étape 1)

1. Faire la mesure réelle entre machines (étape 0 de `ANALYSE-MULTIJOUEUR.md`) : deux réseaux différents, au moins un téléphone, et TURN forcé.
2. Découper `js/net/room.js` (présence / liaisons et identité / hôte / modes), après avoir corrigé TECH-010 et sous la protection de `test-net` et `test-manche`.

### Étape 6 — Avant une 1.0 publique

Remplir `legal.contact`, revoir `PLATEFORMES.md`, et faire des essais sur de vrais appareils (Safari iOS, Android). Décider du sort de la physique réaliste : profil à part ou bascule.

---

## 8. Questions ouvertes pour le propriétaire

1. Le dépôt a été renommé : l'adresse `/Trackigami/` est-elle définitive (pour les liens, la surveillance et les mentions légales) ?
2. Accepte-t-on une **quarantaine documentée** des tests instables hors de la barrière de déploiement, en attendant la correction de TECH-010 ?
3. La campagne d'essais humains passe-t-elle **avant** la suite de la physique réaliste ?
4. Les sept décisions de la refonte (`ANALYSE-PHYSIQUE.md` §8) : qui tranche, et quand ?
5. Quelle adresse de contact pour les pages légales ?

---

## Annexe A — `npm test` dans ce conteneur

- Machine : conteneur Linux, Node du conteneur, sans Deno, sans PostgreSQL, sans tests navigateur.
- `npm test` : 168 fichiers, **2 554 vérifications réussies, 1 échec** (`test-hub.mjs`, voir 4.4), en 148,6 s (8 min 39 s de processeur, en parallèle).
- À comparer avec la recette de la 0.16.19 : 141 fichiers et 2 167 vérifications. Cela fait 27 fichiers et 387 vérifications de plus en 20 versions.
- `test-hub.mjs` relancé seul : même échec (16 ok, 1 échec). Il est reproductible tant que la date reste dans la même semaine.

## Annexe B — Méthode

- Lecture : `README.md`, `CHANGELOG.md` (versions 0.34 à 0.36), `docs/ARCHITECTURE.md`, `docs/ANALYSE-PHYSIQUE.md`, `docs/ANALYSE-MULTIJOUEUR.md`, `docs/PLAN-FINALISATION.md`, `docs/DEPLOIEMENT.md`, `docs/audit/AUDIT_COMPLET.md` (vue d'ensemble et index), `docs/audit/RECETTE-STABILISATION.md` (verdict), en-têtes de tous les autres documents.
- Comptages : `git ls-files` et `wc -l` ; identifiants d'audit par recherche d'expressions dans `AUDIT_COMPLET.md` et `CHANGELOG.md`. Une absence du CHANGELOG ne prouve pas qu'un défaut est ouvert.
- GitHub, en lecture seule : liste des workflows récents, tâches et journal du run de surveillance du 11 décembre, tâches et journal de la tâche `browser` du run de déploiement `46621091651`.
- HTTP : `GET` de `lucjules.github.io/Trackigami/` (200), `lucjules.github.io/Copytrack/` (404) et `lucjules.github.io/Trackigami/js/version.js` (0.36.0).
- Non fait : tests navigateur, Deno, SQL ; Supabase ; essais sur appareil ; relecture complète des 4 095 lignes de `AUDIT_COMPLET.md`.
