// Tyd-peiling: die WOORDE is reeds reg; vra net WANNEER elke reël begin en eindig.
// transkribeer.mjs se reël-tye dryf tot 5,5s by sy venster-nate. Hierdie skrip meet hulle
// oor in vensters van 24s elke 16s, TWEE keer: die tweede rooster is 8s verskuif, sodat 'n
// reël wat in die een op 'n naat val, in die ander in die middel sit. 'n Reël word net gevra
// in 'n venster waar sy huidige begin minstens 4s van albei kante af lê.
// tye-toepas.py lees die uitslag (onset-*.json), neem die mediaan en gooi uitskieters weg.
//   node onset.mjs <van> <tot>      -> onset-<van>.json
import { readFileSync, writeFileSync } from "node:fs";
import { KONTEKS, greep, vra } from "./gemini.mjs";
const segs = JSON.parse(readFileSync("transkripsie-sekondes.json", "utf8"));
const [van, tot] = process.argv.slice(2, 4).map(Number);
const VENSTER = 24, STAP = 16, RAND = 4, SKUIF = 8;
const vensters = [];
for (const s of [0, SKUIF]) for (let a = van - s; a < tot; a += STAP) vensters.push([a, a + VENSTER]);
const uit = {};
await Promise.all(vensters.map(async ([a, b]) => {
  const lyne = segs.map((s, i) => ({ i, ...s })).filter(s => s.begin >= a + RAND && s.begin < b - RAND && s.begin >= van && s.begin < tot);
  if (!lyne.length) return;
  const f = greep(Math.max(0, a), VENSTER, `probe/o-${a}.mp3`);
  const P = `Hierdie ${VENSTER}s-klankgreep kom uit ${KONTEKS} Die frases hieronder word in hierdie greep gesê, in hierdie volgorde. Die woorde is reeds korrek — ek het net die TYE nodig.

Gee vir elke frase die tyd in sekondes vanaf die begin van HIERDIE greep (0 tot ${VENSTER}) waarop sy EERSTE woord begin klink, en waarop sy LAASTE woord klaar is. Luister noukeurig; wees presies tot op 0,1s. As 'n frase nie in die greep te hoor is nie, gee null.

${lyne.map(s => `#${s.i}: ${s.teks}`).join("\n")}

SUIWER JSON: [{"i":<nommer>,"begin":<sekondes|null>,"einde":<sekondes|null>}]`;
  const a0 = Math.max(0, a);
  try {
    for (const x of await vra(f, P, { wag: 200_000, maks: 16384 }))
      if (x.begin != null) (uit[x.i] ??= []).push({ venster: a, begin: +(a0 + x.begin).toFixed(2), einde: x.einde == null ? null : +(a0 + x.einde).toFixed(2) });
  } catch (e) { console.error(`venster ${a}: ${e.message}`); }
}));
writeFileSync(`onset-${van}.json`, JSON.stringify(uit, null, 1));
for (const i of Object.keys(uit).map(Number).sort((x, y) => x - y)) {
  const s = segs[i];
  const m = uit[i].map(x => `${x.begin.toFixed(1)}`).join(" / ");
  console.log(`#${i} huidig ${s.begin.toFixed(1)}  gemeet ${m}  Δ ${(uit[i][0].begin - s.begin).toFixed(1)}  ${s.teks.slice(0, 50)}`);
}
