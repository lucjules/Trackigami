// Internationalisation (français / anglais) : noyau, sans aucune dépendance au navigateur (testé sous Node).
//
// Principe « gettext » : le FRANÇAIS est la langue source et sert de clé. Le code, le HTML et les données du jeu restent écrits en
// français ; en anglais, le texte réellement affiché est traduit au dernier moment par le traducteur DOM (i18n/dom.js), qui s'appuie
// sur ce noyau. Conséquences voulues :
//   - le français n'est jamais touché (aucun dictionnaire chargé, aucune écriture dans le DOM) ;
//   - un texte absent du dictionnaire reste en français : un trou de traduction est une phrase française, jamais un écran cassé ;
//   - pas de refonte des ~25 000 lignes : les textes dynamiques (« 12 pièces · 3 tours ») se traduisent par des modèles à trous.
//
// Dictionnaire (i18n/en.js) : { clé française: traduction }.
//   - clé exacte         : 'Jouer': 'Play'
//   - modèle à trous     : 'Tour {n}/{total}': 'Lap {n}/{total}'     (le texte affiché « Tour 2/3 » est reconnu et ses valeurs reprises)
//   - {x:t} dans la clé  : la valeur captée est elle-même traduite (« Défi du jour : {name:t} », « Garde » devient « Guard »)
//   - {x:w} dans la clé  : la valeur est un seul mot court (nombre, temps, symbole) : empêche un modèle comme « Montée {n} » d'avaler toute une phrase
//   - valeur fonction    : '{n} essais': (v) => `${v.n} ${v.n === '1' ? 'try' : 'tries'}`      (v = valeurs captées, en texte)
//   - clé HTML           : '<b>Rien</b> ne part.': '<b>Nothing</b> leaves.'   (paragraphes à balises : voir i18n/dom.js)
// Les espaces autour du texte sont conservés ; les blancs internes sont réduits à un espace dans la clé comme dans le texte lu.

export const LANGS = ['fr', 'en', 'es'];
export const LANG_NAMES = { fr: 'Français', en: 'English', es: 'Español' };
export const SOURCE_LANG = 'fr';

let lang = SOURCE_LANG;
const exact = new Map();            // clé normalisée -> valeur (chaîne ou fonction)
const patterns = [];                // modèles à trous, du plus spécifique au plus général
const patternKeys = new Set();
const cache = new Map();            // texte lu -> texte traduit (vidé à chaque changement de langue ou de dictionnaire)
const listeners = new Set();
const CACHE_MAX = 4000;

const LETTER = /[A-Za-zÀ-ÿŒœ]/;
export const norm = (s) => s.replace(/\s+/g, ' ').trim();

// ---------------------------------------------------------------- langue
// Choix de la langue au premier lancement. Un joueur qui a déjà des données sur cet appareil reste en français (on ne change pas
// sa langue sans qu'il l'ait demandé) ; un nouvel appareil suit la langue du navigateur : français si elle l'est, anglais sinon.
export function detectLang({ saved, navigatorLanguages = [], fresh = false } = {}) {
  if (LANGS.includes(saved)) return saved;
  const first = String(navigatorLanguages[0] || '').toLowerCase();
  if (fresh && first && !first.startsWith('fr')) return first.startsWith('es') ? 'es' : 'en';      // (COMPLETE-022 : l'espagnol suit le navigateur ; ni français, ni espagnol : l'anglais, plus répandu)
  return SOURCE_LANG;
}

export const getLang = () => lang;
export const LOCALES = { fr: 'fr-FR', en: 'en-GB', es: 'es-ES' };      // formats de dates et de nombres de chaque langue
export const locale = () => LOCALES[lang] || LOCALES.fr;

export function setLang(l) {
  const next = LANGS.includes(l) ? l : SOURCE_LANG;
  if (next === lang) return false;
  lang = next;
  cache.clear();
  for (const fn of listeners) fn(lang);
  return true;
}
export function onLangChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }

// ---------------------------------------------------------------- dictionnaire
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const HOLE = /\{(\w+)(?::([tw]+))?\}/g;
const HOLE_ANY = /\{\w+(?::[tw]+)?\}/;

// Ajoute des entrées { clé: valeur } (appelable plusieurs fois : le dictionnaire est découpé par domaine). Renvoie le nombre d'entrées.
export function register(entries) {
  let n = 0;
  for (const [rawKey, value] of Object.entries(entries)) {
    const key = norm(rawKey);
    exact.set(key, value);
    n++;
    if (!HOLE_ANY.test(key)) continue;
    if (!key.replace(new RegExp(HOLE_ANY.source, 'g'), '').trim()) throw new Error('Modèle sans texte fixe : ' + rawKey);
    const names = [], translate = new Set();
    let src = '', last = 0, m;
    HOLE.lastIndex = 0;
    while ((m = HOLE.exec(key))) {
      src += escapeRe(key.slice(last, m.index)) + (m[2] && m[2].includes('w') ? '(\\S{0,16})' : '([\\s\\S]*?)');
      last = m.index + m[0].length;
      names.push(m[1]);
      if (m[2] && m[2].includes('t')) translate.add(m[1]);
    }
    src += escapeRe(key.slice(last));
    const firstHole = key.search(HOLE_ANY);
    const lastHole = key.lastIndexOf('}');
    patternKeys.add(key);
    const idx = patterns.findIndex((p) => p.key === key);
    const entry = {
      key, value, names, translate, re: new RegExp('^' + src + '$'),
      prefix: key.slice(0, firstHole), suffix: key.slice(lastHole + 1),
      literal: key.replace(new RegExp(HOLE_ANY.source, 'g'), '').length,
      weak: /^\{\w+:t\}.*\{\w+:t\}$/.test(key),        // simple composition « {a:t} (…) : {b:t} » : traduit les morceaux, ne prouve pas qu'un texte soit couvert        // plus il y a de texte fixe, plus le modèle est précis
    };
    if (idx >= 0) patterns[idx] = entry; else patterns.push(entry);
  }
  patterns.sort((a, b) => b.literal - a.literal);
  cache.clear();
  return n;
}

export function resetDictionary() { exact.clear(); patterns.length = 0; patternKeys.clear(); cache.clear(); }
export const dictionarySize = () => exact.size;
export function* entries() { for (const [k, v] of exact) yield [k, v]; }

const fill = (template, vars) => template.replace(/\{(\w+)(?::[tw]+)?\}/g, (all, k) => (k in vars ? String(vars[k]) : all));
const render = (value, vars) => (typeof value === 'function' ? value(vars) : fill(value, vars));

// Traduction d'un texte déjà normalisé : clé exacte, sinon modèle à trous. null = pas de traduction.
function lookup(key, depth = 0, strict = false) {
  const hit = exact.get(key);
  if (hit !== undefined && !patternKeys.has(key)) return typeof hit === 'function' ? hit({}) : hit;
  for (const p of patterns) {
    if (strict && p.weak) continue;
    if (key.length < p.prefix.length + p.suffix.length) continue;
    if (p.prefix && !key.startsWith(p.prefix)) continue;
    if (p.suffix && !key.endsWith(p.suffix)) continue;
    const m = p.re.exec(key);
    if (!m) continue;
    const vars = {};
    p.names.forEach((name, i) => {
      let v = m[i + 1];
      if (p.translate.has(name) && depth < 2) v = translateValue(v, depth + 1);
      if (lang === 'en') v = v.replace(/(\d),(\d)/g, '$1.$2');      // (REC-010) les nombres sont écrits à la française dans le code (« 2,9 km ») : en anglais, la virgule décimale devient un point
      vars[name] = v;
    });
    return render(p.value, vars);
  }
  return null;
}

// Texte décoré (REC-008) : « 🎯 Finir sans réapparition », « ★ Finir en moins de 50.5 s ✓ », « + Sphère », « 🔒 150 ◆ » : des symboles (emoji, ✓, ★, +) autour d'un texte qui, lui, est au dictionnaire.
// Et listes à points médians (« Bonnet de Père Noël · Sapins · Neige », « Noël · 0/4 », « ● connecté · 2 ms ») : chaque morceau qui a sa traduction est traduit, les autres (un nom de circuit, « 2 ms ») restent tels quels. Sans cela, il faudrait une clé par décoration et par liste.
// Jamais utilisé pour décider qu'un texte est « couvert » (hasTranslation reste strict) : seulement pour ne pas laisser du français là où chaque élément a sa traduction.
const DECO_PREFIX = /^[\p{S}\s:]+/u, DECO_SUFFIX = /[\p{S}\s:]+$/u;      // (symboles, espaces, deux-points : « : Pas de connexion internet. » est le texte qui suit un élément en gras)
function lookupComposite(key, depth) {
  // (0.31.3) jamais sur un bloc HTML (« ⛵ Départ en bateau<small …>Défi extrême…</small> », traduit d'un bloc par le traducteur DOM) : une fois le symbole retiré,
  // un modèle à trou (« Départ en {v:t} ») avalait le balisage comme valeur → « ⛵ Start as bateau<small>Défi extrême…</small> ». Sans traduction de bloc, le DOM
  // traduit chaque morceau séparément (« ⛵ Boat start », « Extreme challenge… »), comme avant la 0.31.2.
  if (depth >= 2 || key.includes('<')) return null;
  const pre = (DECO_PREFIX.exec(key) || [''])[0], rest = key.slice(pre.length);
  const suf = (DECO_SUFFIX.exec(rest) || [''])[0], core = rest.slice(0, rest.length - suf.length);
  if ((pre || suf) && core && LETTER.test(core)) {
    const inner = lookup(core, depth + 1) ?? lookupComposite(core, depth + 1);
    if (inner != null) return pre + inner + suf;
  }
  if (key.includes(' · ')) {
    const parts = key.split(' · '), out = [];
    let hit = false;
    for (const part of parts) {
      const tr = LETTER.test(part) ? (lookup(norm(part), depth + 1) ?? lookupComposite(norm(part), depth + 1)) : null;
      if (tr != null) hit = true;
      out.push(tr ?? part);            // (un morceau sans traduction — un nom de circuit, « 2 ms » — reste tel quel)
    }
    if (hit) return out.join(' · ');
  }
  return null;
}

// Valeur captée d'un trou {x:t} : traduite en entier si possible, sinon par morceaux séparés par « / », « + », « · » ou une fin de phrase
// (« T / Entrée » -> « T / Enter » ; « Il faut une arrivée. Départ » -> les deux messages traduits).
function translateValue(v, depth) {
  const whole = lookup(norm(v), depth);
  if (whole != null) return whole;
  // Le code retire souvent le point final d'un message avant de l'insérer devant le point du modèle (« Classement indisponible : {e:t}. ») : on retente avec le point, puis on le retire (REC-007).
  if (!/[.!?…]$/.test(v)) { const dotted = lookup(norm(v) + '.', depth); if (dotted != null) return dotted.replace(/\.$/, ''); }
  const composite = lookupComposite(norm(v), depth);      // (« ✓ » ou « · » autour d'éléments traduits : REC-008)
  if (composite != null) return composite;
  if (!/ [/+·] |[.!?] \S/.test(v)) return v;
  return v.split(/( [/+·] |(?<=[.!?]) )/).map((part, i) => (i % 2 ? part : (lookup(norm(part), depth) ?? part))).join('');
}

// Traduit un texte lu dans le DOM (ou une chaîne HTML). Les blancs de début et de fin sont conservés. Sans traduction : le texte tel quel.
export function translate(text) {
  if (lang === SOURCE_LANG || typeof text !== 'string' || !text || !LETTER.test(text)) return text;       // chrono, vitesse : rien à traduire
  const hit = cache.get(text);
  if (hit !== undefined) return hit;
  const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(text);
  const core = m[2];
  let out = text;
  if (core && LETTER.test(core)) {
    const key = norm(core), tr = lookup(key) ?? lookupComposite(key, 0);
    if (tr != null) out = m[1] + tr + m[3];
  }
  if (cache.size >= CACHE_MAX) cache.clear();
  cache.set(text, out);
  return out;
}

// Le texte (déjà normalisé ou non) a-t-il une entrée au dictionnaire, même identique au français ? (contrôles de couverture)
// Les modèles de pure composition (« {a:t} ({k}) : {b:t} ») ne comptent pas : ils traduisent les morceaux d'une infobulle,
// pas la phrase entière ; un texte qui ne passe que par eux n'est pas « couvert ».
export function hasTranslation(text) {
  const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(String(text));
  return !!m[2] && lookup(norm(m[2]), 0, true) != null;
}

// Pour le code qui écrit un texte hors du DOM (presse-papiers, partage, titre de page, fichier) :
//   t('Tour {n}/{total}', { n: 2, total: 3 })  ->  « Tour 2/3 » ou « Lap 2/3 ».
export function t(template, vars = {}) {
  if (lang === SOURCE_LANG) return fill(template, vars);
  const key = norm(template);
  const hit = exact.get(key);
  if (hit !== undefined) return render(hit, vars);
  return fill(template, vars);
}

// « 25/11/2026 » (jour/mois/année, écrit par le code) -> « 25 Nov 2026 » : en anglais, le mois en lettres ne se confond ni avec un format américain (mois/jour) ni avec le français (REC-010).
export const enDay = (d) => { const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(d)); return m ? new Date(Date.UTC(+m[3], +m[2] - 1, +m[1], 12)).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : d; };

// Pluriel anglais pour les valeurs de modèles : plural('3', 'try', 'tries').
export const plural = (n, one, many) => (Number(n) === 1 ? one : many);

// Un texte contient-il du français probable ? (contrôles de couverture : lettres accentuées ou mots-outils courants)
const FR_WORDS = /(^|[^A-Za-zÀ-ÿ])(le|la|les|un|une|des|du|de|et|ou|est|pas|pour|avec|sans|sur|dans|ton|ta|tes|toi|moi|ce|cette|qui|que|vous|tu|ne|se|au|aux|mon|mes|ici|tout|tous|toutes)([^A-Za-zÀ-ÿ]|$)/i;
export function looksFrench(text) {
  const s = String(text);
  return /[àâçéèêëîïôùûüœÀÂÇÉÈÊËÎÏÔÙÛÜŒ]/.test(s) || FR_WORDS.test(s);
}
