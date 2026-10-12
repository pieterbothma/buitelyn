// Woord-vir-woord tye in 'n greep, gegewe die (benaderde) woorde.
// 'n EERSTE skatting vir 'n snitpunt, nie die finale een nie: op 2026-10-07 was hierdie
// tye 0,35-2s af. Kies die snit met rms.py en bevestig met naat.mjs.
//   node woorde.mjs <begin> <duur> "<woorde>"
import { WIE, greep, vra } from "./gemini.mjs";
const [a, d] = process.argv.slice(2, 4).map(Number);
const f = greep(a, d, `probe/w-${a}.mp3`);
const P = `In hierdie ${d}s-klankgreep sê die sprekers (ongeveer): "${process.argv[4]}". Gee vir ELKE woord wat jy hoor sy begin- en eindtyd in sekondes vanaf die begin van HIERDIE greep, presies tot op 0,05s, en wie dit sê (${WIE}). Skryf die woorde soos jy hulle hoor. SUIWER JSON: [{"w":"...","b":<s>,"e":<s>,"s":${WIE}}]`;
const l = await vra(f, P);
console.log(l.map(x => `${x.s ?? "?"}:${x.w}@${(a + x.b).toFixed(2)}-${(a + x.e).toFixed(2)}`).join("  "));
