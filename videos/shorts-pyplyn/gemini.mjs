// Gedeelde Gemini-oproep vir die peil-helpers (probe, greep, onset, woorde, naat, rande).
//
// Die episode se konteks kom uit episode.env in die werkgids — dieselfde SHOW_KONTEKS en
// SHOW_BEHOU wat transkribeer.mjs uit die omgewing lees, plus SHOW_SPREKERS:
//   SHOW_SPREKERS="AP=André-Pierre du Plessis, die aanbieder|JB=James-Brent Styan, die gas"
// Elke helper het eers sy eie prompt met die gas se naam ingebak gehad; 'n kopie na die
// volgende episode het die vorige gas se naam saamgedra.
//
// Elke oproep het 'n tydgrens. rande.mjs het sonder een op 2026-10-07 vir altyd gehang.
import { readFileSync, existsSync, mkdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { homedir } from "node:os";

const lees = (pad) => !existsSync(pad) ? {} : Object.fromEntries(readFileSync(pad, "utf8").split("\n")
  .map(r => r.match(/^\s*(?:export\s+)?([A-Z_][A-Z0-9_]*)=(.*)$/)).filter(Boolean)
  .map(([, k, v]) => [k, v.trim().replace(/^"(.*)"$/s, "$1").replace(/\\(["\\$`])/g, "$1")]));
for (const [k, v] of Object.entries(lees("episode.env"))) process.env[k] ??= v;
// process.env maak van undefined die string "undefined" — ken dus net 'n gevonde sleutel toe.
const sleutel = process.env.GEMINI_API_KEY || lees(`${homedir()}/die buitelyn/admin/.env.local`).GEMINI_API_KEY;
if (!sleutel) throw new Error("GEMINI_API_KEY ontbreek");
process.env.GEMINI_API_KEY = sleutel;

export const KONTEKS = process.env.SHOW_KONTEKS
  || "'n Afrikaanse sakenuus-program (Buitelyn). Die hoofaanbieder is 'n man (AP).";
export const SPREKERS = Object.fromEntries(
  (process.env.SHOW_SPREKERS || "AP=André-Pierre du Plessis, die aanbieder").split("|")
    .map(s => [s.slice(0, s.indexOf("=")).trim(), s.slice(s.indexOf("=") + 1).trim()]));
export const SPREKER_LYS = Object.entries(SPREKERS).map(([k, v]) => `- ${k}: ${v}`).join("\n");
export const WIE = Object.keys(SPREKERS).map(k => `"${k}"`).join("|");   // vir 'n prompt se JSON-skema

/** Sny [a, a+d) uit die bron as 16k-mono mp3 na probe/. */
export const greep = (a, d, uit, bron = "bron.m4a") => {
  mkdirSync("probe", { recursive: true });
  execFileSync("ffmpeg", ["-v", "error", "-ss", String(a), "-t", String(d), "-i", bron,
    "-vn", "-ac", "1", "-ar", "16000", "-b:a", "64k", uit, "-y"]);
  return uit;
};

/** Stuur een mp3 + prompt, kry geparsde JSON terug. Gooi ná die laaste poging.
 *  'n Herhaal-lus is 'n bekende mislukking: 11-Ferrari se laaste 4s ("'n Ferrari. 'n Ferrari.")
 *  het by temperatuur 0 elke keer gelus ("that's a car, that's a car, …") — in die DENKE, tot by
 *  die tydgrens. Die plafon laat so 'n lus binne sekondes as MAX_TOKENS breek, en elke
 *  herprobeer is warmer (0 → 0,5 → 1); by 0,5-1 het dieselfde greep skoon teruggekom. */
export const vra = async (mp3, prompt, { wag = 120_000, pogings = 3, maks = 8192 } = {}) => {
  const data = readFileSync(mp3).toString("base64");
  let fout;
  for (let p = 0; p < pogings; p++) {
    try {
      const r = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent", {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY },
        body: JSON.stringify({
          contents: [{ parts: [{ inlineData: { mimeType: "audio/mp3", data } }, { text: prompt }] }],
          generationConfig: { temperature: Math.min(p * 0.5, 1), responseMimeType: "application/json", maxOutputTokens: maks },
        }),
        signal: AbortSignal.timeout(wag),
      });
      const j = await r.json();
      const c = j?.candidates?.[0];
      if (c?.finishReason === "MAX_TOKENS") throw new Error("MAX_TOKENS (herhaal-lus?)");
      const t = c?.content?.parts?.[0]?.text;
      if (!t) throw new Error(j?.error?.message || "geen antwoord");
      return JSON.parse(t);
    } catch (e) { fout = e; }
  }
  throw fout;
};
