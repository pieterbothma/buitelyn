"use server";

import { supabaseServer } from "@/lib/supabase/server";
import { IKONE, MAKS_TOESTAND, vandagSast, type WeerData } from "@/lib/weer";
import { haalSeepuntWeer } from "@/lib/weer-met";

/** "Kry Seepunt se weer" — Seepunt van MET Norway (30 min gekas). */
export async function haalWeer(): Promise<{ data: WeerData } | { fout: string }> {
  const sb = await supabaseServer();
  const {
    data: { user },
  } = await sb.auth.getUser();
  if (!user) return { fout: "verbode" };
  const data = await haalSeepuntWeer();
  return data ? { data } : { fout: "MET Norway antwoord nie nou nie. Probeer weer of laai 'n skermskoot op." };
}

/* Lees 'n weer-skermskoot (AccuWeather, Google, die foon se weer-app …) met
   Gemini en gee die velde terug wat die weer-video wys. AP sien en redigeer
   elke veld voor die render — 'n verkeerd gelese "28°" mag nie publiek gaan
   nie. Die blaaier verklein die skermskoot eers (server actions het 'n
   liggaamslimiet van 1MB). */

const SKEMA = {
  type: "OBJECT",
  properties: {
    huidig: { type: "NUMBER", description: "huidige temperatuur in °C" },
    hoog: { type: "NUMBER", nullable: true },
    laag: { type: "NUMBER", nullable: true },
    toestand_en: { type: "STRING" },
    toestand_af: { type: "STRING" },
    vanaand_en: { type: "STRING" },
    vanaand_af: { type: "STRING" },
    ikoon: { type: "STRING", enum: IKONE.map((i) => i.waarde) },
  },
  required: ["huidig", "toestand_en", "toestand_af", "vanaand_en", "vanaand_af", "ikoon"],
};

const OPDRAG = `Read this weather screenshot and return today's weather as JSON.
- Temperatures in °C as whole numbers. "huidig" = the current temperature; "hoog"/"laag" = today's high and tonight's low (null if not shown).
- "toestand_en": the current condition in 1-2 short English words, max ${MAKS_TOESTAND} characters (e.g. "Sunny", "Cloudy", "Light rain").
- "toestand_af": the same in Afrikaans, max ${MAKS_TOESTAND} characters (e.g. "Sonnig", "Bewolk", "Ligte reën").
- "vanaand_en": tonight in 2-3 words (e.g. "Clear tonight", "Rain tonight"); "vanaand_af" the same in Afrikaans (e.g. "Helder vanaand", "Reën vanaand").
- "ikoon": son (clear/sunny), son-wolk (partly cloudy), wolk (cloudy/overcast), reen (rain/showers), storm (thunder), wind (windy is the main story), mis (fog/mist).
- Afrikaans must be pure modern Afrikaans, never Dutch or German words.
- Only report what the screenshot shows. Do not guess numbers.`;

/** "Clear" alleen lees op die kaart soos die huidige weer — die frase moet
 *  self sê dis vir vanaand (Gemini laat dit soms weg, ook by temperature 0). */
function metWoord(frase: string, woord: string): string {
  const f = frase.trim();
  if (!f) return "";
  return (f.toLowerCase().includes(woord) ? f : `${f} ${woord}`).slice(0, 28);
}

export async function leesWeer(vorm: FormData): Promise<{ data: WeerData } | { fout: string }> {
  const sb = await supabaseServer();
  const {
    data: { user },
  } = await sb.auth.getUser();
  if (!user) return { fout: "verbode" };

  const leer = vorm.get("leer");
  if (!(leer instanceof File) || leer.size === 0) return { fout: "Geen skermskoot nie." };
  if (!leer.type.startsWith("image/")) return { fout: "Dit moet 'n beeld wees." };

  const b64 = Buffer.from(await leer.arrayBuffer()).toString("base64");
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${process.env.GEMINI_API_KEY}`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ inline_data: { mime_type: leer.type, data: b64 } }, { text: OPDRAG }] }],
          generationConfig: {
            temperature: 0,
            responseMimeType: "application/json",
            responseSchema: SKEMA,
            thinkingConfig: { thinkingBudget: 0 },
          },
        }),
      }
    );
    const json = await res.json();
    const teks = json?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!res.ok || !teks) return { fout: `Gemini kon dit nie lees nie (${res.status}).` };
    const d = JSON.parse(teks);
    const getal = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.round(v) : null);
    const huidig = getal(d.huidig);
    if (huidig == null) return { fout: "Geen temperatuur op die skermskoot gevind nie." };
    const ikoon = IKONE.some((i) => i.waarde === d.ikoon) ? d.ikoon : "son";
    return {
      data: {
        // Altyd vandag (SAST): skermskote wys "Mon, Nov 30" sonder jaar en Gemini
        // raai dan 'n jaar (2020 in die toets). AP kan die datum self verander.
        datum: vandagSast(),
        huidig,
        hoog: getal(d.hoog),
        laag: getal(d.laag),
        toestand_en: String(d.toestand_en ?? "").slice(0, MAKS_TOESTAND),
        toestand_af: String(d.toestand_af ?? "").slice(0, MAKS_TOESTAND),
        vanaand_en: metWoord(String(d.vanaand_en ?? ""), "tonight"),
        vanaand_af: metWoord(String(d.vanaand_af ?? ""), "vanaand"),
        ikoon,
      },
    };
  } catch (e) {
    return { fout: `Kon nie lees nie: ${e instanceof Error ? e.message : String(e)}` };
  }
}
