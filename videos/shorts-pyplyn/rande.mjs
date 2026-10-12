// Kontroleer elke klaar short se rande: is die eerste en laaste woord heel, of sny ons 'n
// woord af? Transkribeer die eerste en laaste 4s van die KERN (die uitro word afgetrek).
// 'n ⚠-vlag is 'n vraag, nie 'n uitspraak nie — toets dit met naat.mjs op die episode-tyd.
//   node rande.mjs shorts/*.mp4
import { execFileSync } from "node:child_process";
import { greep, vra } from "./gemini.mjs";
const UITRO = 3.6;   // karaoke.py se UITRO_S
const duur = (f) => +execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", f], { encoding: "utf8" });
const P = (d) => `Transkribeer hierdie ${d}s Afrikaanse klankgreep VERBATIM. Merk met [AFGESNY] as die heel EERSTE of heel LAASTE woord halfpad afgesny is (begin of eindig middel-in 'n klank). SUIWER JSON: {"teks":"...","begin_afgesny":true|false,"einde_afgesny":true|false}`;
const luister = (f, a, d) => vra(greep(a, d, `probe/rand-${f.split("/").pop().slice(0, 2)}-${a.toFixed(0)}.mp3`, f), P(d))
  .catch(e => ({ teks: `FOUT ${e.message}` }));
await Promise.all(process.argv.slice(2).map(async (f) => {
  const kern = duur(f) - UITRO;
  const [b, e] = await Promise.all([luister(f, 0, 4), luister(f, kern - 4, 4)]);
  const vlag = (b.begin_afgesny ? " ⚠BEGIN" : "") + (e.einde_afgesny ? " ⚠EINDE" : "");
  console.log(`${f.split("/").pop()}${vlag}\n   begin: ${b.teks}\n   einde: ${e.teks}`);
}));
