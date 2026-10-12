/* Skote: 'n virtuele kamera vir die 9:16-snit — spring op die bron se snitte,
   staan stil terwyl AP stil sit, en pan kort as hy werklik skuif.

   karaoke.py sny een vaste venster per short, op AP se GEMIDDELDE x. Dit werk as
   AP stil sit, maar 'n klaar geredigeerde episode wissel tussen AP in die middel
   (x~0,40) en AP links ingedruk langs 'n dokument (x~0,20) — en binne een skoot
   van 25s het AP op 2026-09-27 van x=0,31 na x=0,05 geleun. 'n Gemiddeld, of selfs
   een venster per skoot, sny dan sy gesig af.

   Twee lesse wat hierdie vorm bepaal het:
   - GEMINI KAN NIE 'N GESIG PLAAS NIE. Hy het AP op 0,50 en 0,52 gesit waar hy op
     0,40 en 0,31 was. macOS se Vision (gesig.swift) is op die pixel af, plaaslik
     en gratis. Gemini word glad nie meer hier gebruik nie.
   - 'n PAN OOR 'N SNIT LYK STUKKEND. By 'n bron-snit spring die venster (die kyker
     sien in elk geval 'n nuwe prent); net BINNE 'n skoot pan dit, en net as AP
     buite 'n dooie sone beweeg.

   node skote.mjs episode.mp4   -> skote.json: {"<begin>-<einde>": [[t, x_links], ...]}
   karaoke.py lees dit en bou 'n stuksgewys-lineêre crop-x. */
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import { execFileSync, spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const VIDEO = process.argv[2];
const shorts = JSON.parse(readFileSync("shorts.json", "utf8"));
const BRON_W = 1920, SNIT_W = 608;
const DREMPEL = 0.3;   // ffmpeg scene-telling vir 'n bron-snit; 'n handgebaar haal selde 0,3
const FPS = 2;         // gesig-monsters per sekonde
/* Die dooie sone is nie 'n smaak nie, dis meetkunde: AP se gesig is ~380px breed in
   'n venster van 608, so sy middel kan ~110px skuif voor die gesig aan 'n rand raak.
   Met 70 het die eerste lopie 18 pans in 35s gegee — 'n senuweeagtige kameraman. */
const DOOIE_SONE = 110; // bron-pixels
const HOU = 2;          // soveel opeenvolgende monsters (1s) buite die sone voor ons volg —
                        // 'n oomblik se leun of handgebaar is nie 'n nuwe posisie nie
const GROOT = 260;      // ... tensy hy so ver spring: dan dadelik
const PAN_S = 0.6;     // 'n pan loop so lank, en EINDIG op die oomblik wat hy daar moet wees
/* Gesig smaller as dit (van die raambreedte) is 'n agtergrond-gesig. In 'n onderhoud se
   wye tweeskoot (2026-10-05, Daniel Naudé) is AP se gesig 0,055 en die gas s'n 0,065-0,08:
   op 0,06 val AP uit ELKE wye skoot, en waar die gas ook net onder val, sny die venster
   die leë muur tussen hulle. Stel KLEINSTE=0.045 vir 'n onderhoud. */
const KLEINSTE = Number(process.env.KLEINSTE || 0.06);

/* Sprekers (opsioneel): sprekers.json = [{begin, einde, kant: "links"|"regs"}] in episode-
   sekondes. 'n Onderhoud se wye skoot het twee ewe groot gesigte meer as 'n 9:16-venster
   uitmekaar, so "die grootste gesig" is 'n muntgooi. Met beurte volg die venster wie praat,
   en 'n beurtwissel BINNE 'n wye skoot word 'n sprong soos 'n multikamera-snit. Beurte
   korter as MIN_BEURT ("ja", "mm") is nie 'n wissel nie — dit sou heen en weer flits. */
const MIN_BEURT = 1.2;
const NA_SNIT = 0.6;   // 'n wissel so naby 'n bron-snit (of die short se rand) word deur die snit self gedra
/* 'n Beurtwissel is net 'n SNIT as die venster van een persoon na 'n ander spring: in die
   wye skoot sit hulle ~1100px uitmekaar. Binne 'n close-up val 'n wissel soms saam met 'n
   leun van 200px — dit is beweging, nie 'n ander persoon nie, en kry 'n gewone pan. */
const SPREKER_SPRONG = 400;
const beurte = existsSync("sprekers.json")
  ? JSON.parse(readFileSync("sprekers.json", "utf8")).filter(b => b.einde - b.begin >= MIN_BEURT)
  : [];
if (beurte.length) console.error(`${beurte.length} spreker-beurte uit sprekers.json`);

/* Die kant met die meeste spreektyd in [a, b) — episode-sekondes. */
const kantIn = (a, b) => {
  const tel = {};
  for (const x of beurte) {
    const oor = Math.min(b, x.einde) - Math.max(a, x.begin);
    if (oor > 0) tel[x.kant] = (tel[x.kant] || 0) + oor;
  }
  return Object.entries(tel).sort((p, q) => q[1] - p[1])[0]?.[0];
};

/* Kies een gesig. Sonder 'n kant: die grootste, soos altyd. Met 'n kant en 'n ware
   tweeskoot (twee gesigte binne 2x van mekaar se grootte) die linkse of regse. In 'n
   close-up is 'n tweede "gesig" 'n foto agter die spreker — dit bly die grootste. */
const groot = (gesigte) => gesigte.filter(x => x.w >= KLEINSTE).sort((a, b) => b.w - a.w);
const paarVan = (gesigte) => {
  const g = groot(gesigte);
  return g.filter(x => x.w >= g[0]?.w / 2).sort((a, b) => a.x - b.x);
};
const kiesGesig = (gesigte, kant) => {
  const paar = paarVan(gesigte);
  if (!kant || paar.length < 2) return groot(gesigte)[0];
  return kant === "links" ? paar[0] : paar.at(-1);
};

mkdirSync("skote", { recursive: true });
const GESIG = "skote/gesig";
if (!existsSync(GESIG)) {
  execFileSync("swiftc", ["-O", join(dirname(fileURLToPath(import.meta.url)), "gesig.swift"), "-o", GESIG]);
}

const snitte = (t0, duur) => {
  const r = spawnSync("ffmpeg", ["-v", "info", "-ss", String(t0), "-t", String(duur), "-i", VIDEO,
    "-an", "-vf", `select='gt(scene,${DREMPEL})',showinfo`, "-f", "null", "-"], { encoding: "utf8" });
  return [...r.stderr.matchAll(/pts_time:([0-9.]+)/g)].map(m => +m[1]).filter(t => t > 0.05 && t < duur - 0.05);
};

const klamp = (x) => Math.max(0, Math.min(BRON_W - SNIT_W, Math.round(x - SNIT_W / 2)));

const uit = existsSync("skote.json") ? JSON.parse(readFileSync("skote.json", "utf8")) : {};
for (const k of shorts) {
  const sleutel = `${k.begin}-${k.einde}`;
  if (uit[sleutel]) continue;
  const duur = k.einde - k.begin;

  // Gesigte, FPS keer per sekonde, in een ffmpeg-lopie.
  const gids = `skote/r-${k.begin}`;
  rmSync(gids, { recursive: true, force: true });
  mkdirSync(gids, { recursive: true });
  execFileSync("ffmpeg", ["-v", "error", "-ss", String(k.begin), "-t", String(duur), "-i", VIDEO,
    "-vf", `fps=${FPS},scale=640:-1`, `${gids}/%05d.jpg`]);
  const lêers = readdirSync(gids).filter(f => f.endsWith(".jpg")).sort();
  const reëls = execFileSync(GESIG, lêers.map(f => `${gids}/${f}`), { encoding: "utf8" }).trim().split("\n");
  // fps-filter se n-de raam sit op (n - 0,5)/FPS — die middel van sy tydvak.
  const rou = reëls.map((r, i) => ({ t: (i + 0.5) / FPS, gesigte: JSON.parse(r).gesigte }));

  // Grense = die bron se snitte plus beurtwissels wat nie reeds op 'n snit val nie.
  const bron = snitte(k.begin, duur);
  const wissels = beurte.slice(1)
    .filter((x, i) => x.kant !== beurte[i].kant)
    .map(x => x.begin - k.begin)
    // sprekers.json se beurte loop oor ALLE shorts: die naat tussen een short se laaste beurt en
    // die volgende s'n is nie 'n wissel nie (dit het 'n flits van 0,16s aan die begin gegee).
    .filter(t => t > NA_SNIT && t < duur - NA_SNIT && bron.every(s => Math.abs(s - t) >= NA_SNIT));
  const isWissel = new Set(wissels);
  const grense = [...new Set([0, ...bron, ...wissels, duur])].sort((a, b) => a - b);
  const punte = [];   // [t, x_links]
  let skote = 0, c = null, sprong = 0;
  const monsters = [];
  for (let s = 0; s < grense.length - 1; s++) {
    const [a, b] = [grense[s], grense[s + 1]];
    const kant = beurte.length ? kantIn(k.begin + a, k.begin + b) : undefined;
    const opsies = rou.filter(m => m.t >= a && m.t < b);
    /* In 'n tweeskoot waar die spreker vir 'n oomblik wegkyk, vind Vision net die ANDER
       gesig — en die venster sou na die luisteraar spring. Het ons in hierdie skoot al
       albei gesien, is 'n enkele gesig aan die verkeerde kant 'n gat: hou die posisie.
       Sonder 'n paar (die oor-die-skouer-hoek, waar die gas net sy agterkop wys) is die
       enkele gesig die regte keuse — dis 'n reaksieskoot. */
    const paarGesien = kant && opsies.some(m => paarVan(m.gesigte).length >= 2);
    const binne = opsies.map(m => {
      const g = kiesGesig(m.gesigte, kant);
      const verkeerdeKant = g && (kant === "links") !== (g.x < 0.5);
      if (paarGesien && paarVan(m.gesigte).length < 2 && verkeerdeKant) return { t: m.t, x: null };
      return { t: m.t, x: g ? g.x * BRON_W : null };
    });
    monsters.push(...binne);
    const met = binne.filter(m => m.x != null);
    // Geen gesig in die hele skoot (b-roll): die middel. Argiefmateriaal is so gekomponeer.
    const nuut = met.length ? met[0].x : BRON_W / 2;
    // 'n Beurtwissel binne 'n close-up (een gesig) is geen snit nie: hou c en laat die
    // gewone volg-reëls hieronder pan as die spreker wel geskuif het.
    const bly = isWissel.has(a) && c != null && Math.abs(nuut - c) <= SPREKER_SPRONG;
    if (!bly) {
      c = nuut;
      // Die skoot se eerste waarde geld van sy eerste raam af — 'n sprong, nie 'n pan nie.
      if (punte.length) punte.push([Math.max(0, a - 0.001), punte.at(-1)[1]]);
      punte.push([a, klamp(c)]);
      if (isWissel.has(a)) sprong++; else skote++;
    }
    let buite = [];
    for (const m of met) {
      if (Math.abs(m.x - c) <= DOOIE_SONE) { buite = []; continue; }
      buite.push(m);
      if (buite.length < HOU && Math.abs(m.x - c) < GROOT) continue;
      const doel = buite.reduce((s, x) => s + x.x, 0) / buite.length;
      const begin = Math.max(a, buite[0].t - PAN_S, punte.at(-1)[0]);
      if (begin > punte.at(-1)[0]) punte.push([begin, klamp(c)]);
      c = doel;
      punte.push([Math.max(begin + 0.2, buite[0].t), klamp(c)]);
      buite = [];
    }
  }
  // Vou herhalings saam: net waar die venster werklik skuif, is 'n punt nodig.
  const skoon = punte.filter((p, i) => i === 0 || i === punte.length - 1 ||
    !(p[1] === punte[i - 1][1] && p[1] === punte[i + 1][1]));
  uit[sleutel] = skoon.map(([t, x]) => [+t.toFixed(3), x]);
  writeFileSync("skote.json", JSON.stringify(uit));
  const pans = skoon.filter((p, i) => i && p[1] !== skoon[i - 1][1]).length;
  console.error(`${k.titel.slice(0, 36).padEnd(36)} ${skote} skote, ${sprong} beurtspronge, ${pans} skuiwe, ` +
    `${monsters.filter(m => m.x == null).length}/${monsters.length} rame sonder gesig`);
}
