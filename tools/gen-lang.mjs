// Génère le dictionnaire d'une langue pour un domaine (COMPLETE-022, docs/I18N.md) : node tools/gen-lang.mjs <langue> <domaine> <fichier de traductions>   (ex. : es race traductions.txt)
// Le fichier de traductions : une ligne « n|traduction » par entrée, n étant le rang de l'entrée dans js/i18n/en/<domaine>.js (« = » : valeur identique à la clé ; « FN: … » : fonction JS).
// Les clés (le français) viennent du dictionnaire anglais, jamais retapées : une traduction ne peut pas être alignée sur la mauvaise clé. Liste des entrées à traduire : node tools/dump-lang.mjs <domaine>.
// ATTENTION : réécrit js/i18n/<langue>/<domaine>.js en entier.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const { PARTS } = await import('../js/i18n/en.js');
const [, , lang, part, file] = process.argv;
if (!/^[a-z]{2}$/.test(String(lang)) || lang === 'fr' || lang === 'en') { console.error('usage : node tools/gen-lang.mjs <langue (ni fr ni en)> <domaine> <fichier>'); process.exit(2); }
const ents = Object.entries(PARTS[part]);
const tr = new Map();
for (const line of readFileSync(file, 'utf8').split('\n')) {
  if (!line.trim()) continue;
  const i = line.indexOf('|');
  const n = +line.slice(0, i);
  if (!Number.isInteger(n) || n < 0 || n >= ents.length || tr.has(n)) throw new Error('ligne invalide ou en double : ' + line.slice(0, 60));
  tr.set(n, line.slice(i + 1));
}
const q = (s) => "'" + s.replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'";
const missing = ents.map((_, i) => i).filter((i) => !tr.has(i));
if (missing.length) { console.error(`${part} : ${missing.length} entrée(s) sans traduction (${missing.slice(0, 12).join(', ')}…)`); process.exit(1); }
const out = ents.map(([k], i) => { const v = tr.get(i); return `  ${q(k)}: ${v === '=' ? q(k) : v.startsWith('FN:') ? v.slice(3).trim() : q(v)},`; });
mkdirSync(new URL(`../js/i18n/${lang}/`, import.meta.url), { recursive: true });
writeFileSync(new URL(`../js/i18n/${lang}/${part}.js`, import.meta.url), `// Dictionnaire « ${lang} » — domaine « ${part} » (COMPLETE-022) : mêmes clés que js/i18n/en/${part}.js ; à FAIRE RELIRE par un locuteur natif.\n// Généré par tools/gen-lang.mjs à partir d'une traduction numérotée ; les clés ne sont jamais retapées.\n\nexport default {\n${out.join('\n')}\n};\n`);
console.log(lang, part, ents.length, 'entrées écrites');
