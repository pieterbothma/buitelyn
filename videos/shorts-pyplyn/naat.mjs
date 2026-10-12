// Toets 'n snitpunt direk: transkribeer [t-3, t) en [t, t+3) APART.
// Wat in die NÁ-greep gehoor word, val buite die short — dis die betroubare helfte. Gemini
// laat woorde aan BEIDE rande van 'n greep val, so 'n "skoon" rand bewys op sy eie niks:
// 'n snit is eers reg as 'n rms.py-dip en die naat saamstem.
//   node naat.mjs t1 t2 ...
import { KONTEKS, greep, vra } from "./gemini.mjs";
const P = (d) => `Transkribeer hierdie ${d}s Afrikaanse klankgreep (uit ${KONTEKS}) VERBATIM, woord vir woord, ook halwe woorde aan die rande. Niks byvoeg nie. Is daar geen spraak nie, gee "". SUIWER JSON: {"teks":"..."}`;
const luister = (a, d) => vra(greep(a, d, `probe/naat-${a.toFixed(2)}.mp3`), P(d)).then(j => j.teks, e => `FOUT ${e.message}`);
const tye = process.argv.slice(2).map(Number);
const uit = await Promise.all(tye.map(async t => [t, await luister(t - 3, 3), await luister(t, 3)]));
for (const [t, voor, na] of uit) console.log(`${t.toFixed(2)}  …${voor}  ‖  ${na}…`);
