// Herluister per venster: gee elke konsep-reël terug soos dit WERKLIK gesê is, EN wie dit sê.
// transkribeer.mjs se man/vrou-etiket kan twee mans nie skei nie, en die spreker stuur die
// virtuele kamera in 'n onderhoud se wye skote (skote.mjs + sprekers.json).
// Die spreker-etiket is 'n EERSTE skatting: op 2026-10-07 het dit JB se hele antwoord
// ("Markus Jooste is oorlede…") as AP gemerk. Bevestig elke beurt wat 'n snit stuur met
// mondstrook.py. Die TEKS is betroubaar, die reëlnommer nie altyd nie (2026-10-05: twee
// vensters het hul nommers verskuif) — toets elke regstelling met greep.mjs, nooit in bulk.
//   node probe.mjs '[[a,b],...]' [uit.json]
import { readFileSync, writeFileSync } from "node:fs";
import { KONTEKS, SPREKER_LYS, WIE, greep, vra } from "./gemini.mjs";
const segs = JSON.parse(readFileSync("transkripsie-sekondes.json", "utf8"));
const W = JSON.parse(process.argv[2]);
const out = {};
const PARALLEL = 6;
const werk = async ([a, b]) => {
  const lyne = segs.map((s, i) => ({ i, ...s })).filter(s => s.einde > a && s.begin < b);
  if (!lyne.length) return;
  const f = greep(a, b - a, `probe/${a}-${b}.mp3`);
  const draft = lyne.map(s => `#${s.i} [${(s.begin - a).toFixed(1)}] ${s.teks}`).join("\n");
  const P = `Hierdie klankgreep kom uit ${KONTEKS}
Die sprekers:
${SPREKER_LYS}
Hulle gebruik soms Engelse woorde.

Hieronder is 'n KONSEP-transkripsie met reëlnommers (#) en tye relatief tot die greep. Die konsep het mis-gehoorde woorde, eiename en Engelse frases.

Luister noukeurig en gee elke reël terug soos dit WERKLIK gesê is — woord vir woord, in die taal waarin dit gesê is (Engelse woorde bly Engels). Hou dieselfde reëlnommers. Hou herhalings en "um" net as dit werklik gesê is. Moenie iets verfraai of regmaak wat die spreker self verkeerd gesê het nie.
Sê ook WIE die reël sê: ${WIE}. Bevat een reël meer as een spreker, kies die een wat die meeste daarvan sê.

SUIWER JSON: [{"i":<nommer>,"teks":"<wat gesê is>","spreker":${WIE},"seker":<true|false>}]

KONSEP:
${draft}`;
  try {
    const lys = await vra(f, P, { wag: 240_000, maks: 32768 });
    out[`${a}-${b}`] = lyne.map(s => { const n = lys.find(x => x.i === s.i);
      return { i: s.i, begin: s.begin, einde: s.einde, oud: s.teks, nuut: n?.teks, spreker: n?.spreker, seker: n?.seker }; });
  } catch (e) { console.error(`venster ${a}-${b}: ${e.message}`); }
};
for (let i = 0; i < W.length; i += PARALLEL) await Promise.all(W.slice(i, i + PARALLEL).map(werk));
writeFileSync(process.argv[3] || "probe-uitslag.json", JSON.stringify(out, null, 1));
for (const [k, v] of Object.entries(out).sort((x, y) => parseFloat(x[0]) - parseFloat(y[0]))) {
  console.log(`\n=== ${k} ===`);
  for (const s of v) {
    const wie = (s.spreker || "?").padEnd(6);
    console.log(s.oud === s.nuut ? `  #${s.i} ${wie} = ${s.oud}` : `  #${s.i} ${wie} - ${s.oud}\n              + ${s.nuut}${s.seker === false ? "  (onseker)" : ""}`);
  }
}
