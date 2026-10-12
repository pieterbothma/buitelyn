/* Kies short-kandidate uit die transkripsie, met die skoot-kaart langsaan.
   Die skoot-kaart is nie versiering nie: 'n oomblik wat lekker klink maar oor
   'n split-skoot val, sny in 9:16 AP se gesig middeldeur. */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
const SLEUTEL = process.env.GEMINI_API_KEY;
const segs = JSON.parse(readFileSync("transkripsie-sekondes.json", "utf8"));
/* Die skoot-kaart is OPTIONEEL. Buitelyn het dit nodig gehad toe AP nog tussen
   uitlegte beweeg het; noudat hy stil sit — en by 'n klank-episode waar daar
   glad geen beeld is nie — is daar niks om te karteer nie. Sonder die lêer val
   die verryking hieronder vanself terug na "solo" met apX null. */
const kaart = existsSync("skoot-kaart.json")
  ? JSON.parse(readFileSync("skoot-kaart.json", "utf8"))
  : [];
if (!kaart.length) console.error("geen skoot-kaart — alles word as 'solo' hanteer");

const mmss = (t) => `${Math.floor(t/60)}:${String(Math.floor(t%60)).padStart(2,"0")}`;
const teks = segs.map(s => `[${s.begin.toFixed(1)}] ${s.teks}`).join("\n");

const duurTot = segs.at(-1).einde;

/* Die beskrywing van die show is nie versiering nie — dit stuur wat die model
   as 'n "goeie oomblik" tel. 'n Sakenuus-episode se sterk oomblik is 'n syfer;
   'n podcast-gesprek s'n is 'n stelling of 'n storie. */
const SHOW = process.env.SHOW || "buitelyn";
const BESKRYWING = process.env.SHOW_BESKRYWING || (SHOW === "buitelyn"
  ? "Afrikaanse sakenuus-episode (Buitelyn, aangebied deur AP)"
  : `Afrikaanse episode (${SHOW})`);

const PROMPT = `Hieronder is die volledige transkripsie van 'n ${mmss(duurTot)} ${BESKRYWING}. Elke reël begin met sy tyd in sekondes.

Kies ELKE oomblik wat op sy eie as vertikale short (TikTok/Reels/YouTube Shorts) kan staan.

Daar is GEEN teiken-getal nie. Moenie tot 'n getal opvul nie, en moenie 'n sterk oomblik weglaat om by 'n getal te pas nie. Het die episode ses sulke oomblikke, gee ses; het dit twintig, gee twintig. Die maatstaf is die oomblik self, nooit die tel nie.

Wat 'n goeie short maak:
- 'n Sterk eerste sin wat op sy eie sin maak, sonder konteks
- 'n Volledige gedagte binne 20–55 sekondes
- 'n Mening, 'n verrassende syfer, 'n sterk stelling of 'n storie — nie 'n opsomming nie
- Dit moet klaarmaak wat dit begin. Nie middel-in afsny nie.

Lewer SUIWER JSON — 'n lys:
{"begin":<sekondes>,"einde":<sekondes>,"titel":"<kort Afrikaanse titel>","hook":"<die eerste sin, verbatim>","hoekom":"<een sin: hoekom dit werk>","onderwerp":"<een of twee woorde uit HIERDIE episode se eie inhoud>"}

KRITIEK
- "begin" moet op 'n natuurlike sinsbegin val, presies by 'n reël se tyd hierbo.
- 20 tot 55 sekondes lank. Verkies 25–45.
- Kies uit VERSKILLENDE dele van die episode, nie almal uit een onderwerp nie.
- Kandidate mag NIE oorvleuel nie. Elke venster moet 'n eie stuk van die episode wees.
- Net die JSON-lys.

TRANSKRIPSIE:
${teks}`;

/* Stukkende JSON hier is 'n AFGEKAPTE antwoord, nie 'n slegte antwoord nie —
   dieselfde les as die transkripsie-skrip. Vra weer; red eers as die laaste
   poging ook breek, en red dan die heel objekte wat wel deurgekom het. */
async function vraKandidate() {
  for (let poging = 1; poging <= 3; poging++) {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${SLEUTEL}`, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ contents: [{ parts: [{ text: PROMPT }] }],
        generationConfig: { temperature: 0.4, responseMimeType: "application/json", maxOutputTokens: 65536 } }),
      signal: AbortSignal.timeout(240_000),
    });
    const rou = (await res.json())?.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
    try {
      const lys = JSON.parse(rou);
      if (Array.isArray(lys) && lys.length) return lys;
    } catch {
      if (poging < 3) { console.error(`  afgekap, probeer weer (${poging}/3)`); continue; }
      const gered = [...rou.matchAll(/\{[^{}]*"begin"[^{}]*\}/g)]
        .map(m => { try { return JSON.parse(m[0]); } catch { return null; } }).filter(Boolean);
      console.error(`  steeds afgekap — ${gered.length} kandidate gered`);
      return gered;
    }
  }
  return [];
}
const kandidate = (await vraKandidate()).filter(k => typeof k?.begin === "number" && typeof k?.einde === "number");
if (!kandidate.length) { console.error("geen kandidate nie"); process.exit(1); }

/* Die prompt vra vir geen oorvleueling nie, maar 'n prompt is nie 'n waarborg
   nie. Sonder 'n teiken-getal het die model meer ruimte om dieselfde oomblik
   twee keer te sny. Ons hou die vroegste en laat val enigeen wat meer as 'n
   kwart van sy eie lengte met 'n reeds-gehoue venster deel. */
kandidate.sort((a, b) => a.begin - b.begin);
const gehou = [];
for (const k of kandidate) {
  const oor = (g) => Math.min(g.einde, k.einde) - Math.max(g.begin, k.begin);
  const bots = gehou.find(g => oor(g) > (k.einde - k.begin) * 0.25);
  if (bots) {
    console.error(`  oorvleuel — laat val ${mmss(k.begin)}–${mmss(k.einde)} "${k.titel}" (bots met ${mmss(bots.begin)})`);
    continue;
  }
  gehou.push(k);
}
console.error(`${gehou.length} kandidate gehou uit ${kandidate.length}`);

/* Vir elke kandidaat: watter uitlegte val binne sy venster? Dit besleg hoe die
   9:16-snit moet werk, en waarsku waar dit glad nie gaan werk nie. */
const verryk = gehou.map(k => {
  const binne = kaart.filter(x => x.t >= k.begin - 2 && x.t <= k.einde + 2);
  const tel = {}; binne.forEach(x => tel[x.uitleg] = (tel[x.uitleg]||0)+1);
  const oorheers = Object.entries(tel).sort((a,b) => b[1]-a[1])[0]?.[0] ?? "solo";
  const aps = binne.map(x => x.ap).filter(x => x !== null);
  const gemAp = aps.length ? aps.reduce((a,b)=>a+b,0)/aps.length : null;
  const gemengd = Object.keys(tel).length > 1;
  return { ...k, duur: +(k.einde - k.begin).toFixed(1), uitleg: oorheers, gemengd,
           uitlegte: tel, apX: gemAp === null ? null : +gemAp.toFixed(2) };
});
writeFileSync("shorts.json", JSON.stringify(verryk, null, 1));

for (const k of verryk) {
  const snit = k.uitleg === "split" ? "LINKS-snit" : k.uitleg === "broll" ? "b-roll (geen AP)" : "middel-snit";
  console.log(`\n${mmss(k.begin)}–${mmss(k.einde)}  (${k.duur}s)  [${k.onderwerp}]`);
  console.log(`  ${k.titel}`);
  console.log(`  hook: "${k.hook}"`);
  console.log(`  ${k.hoekom}`);
  console.log(`  9:16: ${snit}${k.apX !== null ? ` (AP x=${k.apX})` : ""}${k.gemengd ? ` — GEMENG: ${JSON.stringify(k.uitlegte)}` : ""}`);
}
