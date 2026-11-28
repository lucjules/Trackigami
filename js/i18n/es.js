// Dictionnaire espagnol (COMPLETE-022) : l'assemblage des dictionnaires par domaine (js/i18n/es/*.js), mêmes domaines et mêmes clés que le dictionnaire anglais (js/i18n/en.js). Chargé à la demande
// (voir i18n/boot.js). Traduction produite sans locuteur natif : À FAIRE RELIRE (docs/I18N.md). Les clés sont le FRANÇAIS, comme pour l'anglais.
import shell from './es/shell.js';
import race from './es/race.js';
import online from './es/online.js';
import editor from './es/editor.js';
import pieces from './es/pieces.js';
import data from './es/data.js';
import tracks from './es/tracks.js';
import custom from './es/custom.js';
import hub from './es/hub.js';
import legal from './es/legal.js';
import mechanics from './es/mechanics.js';

export const PARTS = { shell, race, online, editor, pieces, data, tracks, custom, hub, legal, mechanics };
export default Object.assign({}, ...Object.values(PARTS));
