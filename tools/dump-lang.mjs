// Liste les entrées d'un domaine à traduire, numérotées (COMPLETE-022, docs/I18N.md) : node tools/dump-lang.mjs <domaine> [de] [à]
//   « n|clé française »  ; avec « ⟨en: … ⟩ » (la traduction anglaise) quand la clé est courte et ambiguë, et le code de la fonction quand l'anglais est une fonction (pluriels, rangs).
// Les traductions se rendent sous la forme « n|traduction » (voir tools/gen-lang.mjs).
const { PARTS } = await import('../js/i18n/en.js');
const [, , part, f = '0', t = '99999'] = process.argv;
if (!PARTS[part]) { console.error('domaine inconnu. Domaines : ' + Object.keys(PARTS).join(', ')); process.exit(2); }
const ents = Object.entries(PARTS[part]);
for (let i = +f; i < Math.min(+t, ents.length); i++) {
  const [k, v] = ents[i];
  let extra = '';
  if (typeof v === 'function') extra = ' ⟨FN: ' + v.toString().replace(/\s+/g, ' ') + '⟩';
  else if (k.length < 22) extra = ' ⟨en: ' + v + '⟩';
  console.log(i + '|' + k + extra);
}
