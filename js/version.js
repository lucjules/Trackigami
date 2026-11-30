// Numéros de version du jeu (une seule source), et son nom.
//
// GAME_NAME : le nom du jeu tel que le joueur le voit (titres, menu, textes, auteur des circuits officiels). Les identifiants techniques gardent l'ancien
// nom « copytrack » (clés de sauvegarde du navigateur, window.copytrack, dépôt, projet du serveur) : les changer ferait perdre leurs données aux joueurs.
// index.html, manifest.webmanifest et le modèle du wiki l'écrivent aussi : tools/test-legal.mjs vérifie qu'ils concordent.
export const GAME_NAME = 'Trackigami';
// Préfixe des fichiers que le jeu propose au téléchargement (vidéos, sauvegardes) : le nom en minuscules, sans accent ni espace.
export const FILE_PREFIX = GAME_NAME.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-');
//
// VERSION : la version affichée au joueur ; à incrémenter à chaque modification livrée (package.json doit concorder : un test le vérifie).
export const VERSION = 'bêta 0.35.0';

// PHYS_VER : la version de la PHYSIQUE. Les replays, les records, les fantômes importés, les classements en ligne et les salons
// multijoueurs sont tous liés à ce numéro : un replay enregistré avec une autre physique ne redonne pas la même course.
// À incrémenter dès que la physique, la géométrie des pièces ou les circuits intégrés changent. Ce n'est plus à retenir de tête :
// `node tools/phys-fingerprint.mjs` (npm test) échoue tant que la physique a changé sans que ce numéro bouge.
export const PHYS_VER = 39;

// NET_VER : la version du PROTOCOLE du multijoueur (format du paquet d'état, messages du salon, championnat). Deux joueurs ne peuvent courir ensemble que
// s'ils ont le même PHYS_VER (même physique) ET le même NET_VER (ils se comprennent). À incrémenter dès que le format d'un message change.
// 3 (0.9.25) : message « rules » (règles de la partie choisies par l'hôte).
// 4 (0.9.38) : reconnexion (hello, bye, hostover ; place gardée 20 s, état du championnat renvoyé avec les arrivées de la manche).
// 5 (0.16.15) : époque de lancement e dans start, track, live, cup, round, rend, cupstop, finish et hello ; « track » ne lance plus ; « live » (course libre de
//   l'hôte réellement en cours) ; finish porte son circuit ; « cupsync » et résultats de manche fusionnés (migration d'hôte) ; voir supabase/MULTI.md.
//   (0.16.16, sans nouveau numéro : le 5 n'avait pas été publié) identité de salle et rôle d'hôte : « hi » / « hello » (défi et preuve signée par liaison), « order » et
//   « orderq » (ordre d'arrivée), « hostover » porte l'ordre, offres et réponses WebRTC signées (« p »), engagement « c » dans la présence ; à réincrémenter si
//   la 0.16.15 est diffusée avant. Voir supabase/MULTI.md, « Identité, rôle d'hôte et vie privée ».
// 6 (0.32.0) : bots (liste « bots » du championnat, identifiants « bot:N » sur la grille et dans les résultats), délai de fin de manche « grace » du championnat,
//   réglages de la salle (« cfg » : places, salle fermée ; « max » et « lock » dans la présence de l'hôte), « kick » (exclusion), « emote » (messages rapides).
// 7 (0.33.0) : chocs entre voitures refaits (capsules orientées, rotation, frottement : deux versions ne verraient pas le même contact) ; « propose » (course
//   suivante), « pub » dans « cfg », bots dans « start » et « live » (second commit de la 0.32.0, arrivé après sa fusion).
// 8 (0.34.0) : bots pilotés autrement (couloirs, style, réaction au départ, évitement) : un joueur de la 0.33 ne calculerait pas les mêmes bots.
export const NET_VER = 8;
