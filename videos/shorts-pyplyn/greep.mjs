// Vars transkripsie van een kort greep (25-30s werk die beste) met tye en sprekers — die
// skeidsregter as twee metings verskil, en die bron vir eiename binne 'n short.
//   node greep.mjs <begin> <duur> ["ekstra konteks, bv. eiename wat hier val"]
import { KONTEKS, SPREKER_LYS, WIE, greep, vra } from "./gemini.mjs";
const [a, d] = process.argv.slice(2, 4).map(Number);
const f = greep(a, d, `probe/greep-${a}.mp3`);
const P = `Hierdie ${d}s-klankgreep kom uit ${KONTEKS}
Die sprekers:
${SPREKER_LYS}
${process.argv[4] || ""}
Transkribeer VERBATIM in Afrikaans (Engelse woorde bly Engels), met tye in sekondes vanaf die begin van HIERDIE greep (0 tot ${d}). Breek elke 1-5 sekondes.
SUIWER JSON: [{"begin":<s>,"einde":<s>,"spreker":${WIE},"teks":"..."}]`;
for (const x of await vra(f, P, { maks: 16384 })) console.log(`${(a + x.begin).toFixed(1)}-${(a + x.einde).toFixed(1)} ${x.spreker}: ${x.teks}`);
