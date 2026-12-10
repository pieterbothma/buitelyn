/* Seepunt se weer outomaties, van MET Norway (api.met.no — die data agter
   yr.no). Gratis, geen sleutel nie, kommersiële gebruik toegelaat onder
   CC BY 4.0 — die byskrif moet "Weer: MET Norway" sê. Hulle vereis 'n
   User-Agent wat die toepassing identifiseer, en vra dat ons kas eerder as
   om elke versoek deur te stuur (ons kas 30 min).

   Die omskakeling is 'n suiwer funksie (getoets in weer-met.test.ts); geen
   KI nie — MET se simboolkodes word direk na ons ikone en woorde gekaart. */

import type { Ikoon, WeerData } from "./weer";

export const SEEPUNT = { lat: -33.9157, lon: 18.3867 };
export const MET_KREDIET = "Weer: MET Norway";
const SAST_MS = 2 * 3600_000;
const WINDERIG_MS = 11; // m/s ≈ 40 km/h; harder as dit oor die dag waai = "Winderig"

type Ry = {
  time: string;
  data: {
    instant: { details: { air_temperature?: number; wind_speed?: number } };
    next_1_hours?: { summary?: { symbol_code?: string } };
    next_6_hours?: { summary?: { symbol_code?: string } };
  };
};
export type MetAntwoord = { properties: { timeseries: Ry[] } };

type Woorde = { ikoon: Ikoon; en: string; af: string; nag_en: string; nag_af: string };

/** "lightrainshowers_day" → woorde en ikoon. Volgorde maak saak: donder
 *  wen bo reën, reën bo wolke. */
export function kaartSimbool(kode: string): Woorde {
  const k = kode.replace(/_(day|night|polartwilight)$/, "");
  if (k.includes("thunder"))
    return { ikoon: "storm", en: "Thunderstorms", af: "Donderstorms", nag_en: "Storms tonight", nag_af: "Donderstorms vanaand" };
  if (k.includes("snow"))
    return { ikoon: "wolk", en: "Snow", af: "Sneeu", nag_en: "Snow tonight", nag_af: "Sneeu vanaand" };
  if (/rain|sleet|drizzle/.test(k)) {
    if (k.startsWith("heavy"))
      return { ikoon: "reen", en: "Heavy rain", af: "Swaar reën", nag_en: "Heavy rain tonight", nag_af: "Swaar reën vanaand" };
    if (k.includes("showers"))
      return { ikoon: "reen", en: "Showers", af: "Buie", nag_en: "Showers tonight", nag_af: "Buie vanaand" };
    if (k.startsWith("light"))
      return { ikoon: "reen", en: "Light rain", af: "Ligte reën", nag_en: "Light rain tonight", nag_af: "Ligte reën vanaand" };
    return { ikoon: "reen", en: "Rain", af: "Reën", nag_en: "Rain tonight", nag_af: "Reën vanaand" };
  }
  if (k === "fog") return { ikoon: "mis", en: "Fog", af: "Mis", nag_en: "Fog tonight", nag_af: "Mis vanaand" };
  if (k === "cloudy")
    return { ikoon: "wolk", en: "Cloudy", af: "Bewolk", nag_en: "Cloudy tonight", nag_af: "Bewolk vanaand" };
  if (k === "partlycloudy")
    return { ikoon: "son-wolk", en: "Partly cloudy", af: "Deels bewolk", nag_en: "Partly cloudy tonight", nag_af: "Deels bewolk vanaand" };
  if (k === "fair")
    return { ikoon: "son", en: "Mostly sunny", af: "Meestal sonnig", nag_en: "Mostly clear tonight", nag_af: "Meestal helder vanaand" };
  return { ikoon: "son", en: "Sunny", af: "Sonnig", nag_en: "Clear tonight", nag_af: "Helder vanaand" };
}

const simbool = (r: Ry) => r.data.next_1_hours?.summary?.symbol_code ?? r.data.next_6_hours?.summary?.symbol_code;
/** SAST-uur (0-23) en SAST-datum van 'n UTC-tydstempel. */
const sast = (iso: string) => {
  const d = new Date(Date.parse(iso) + SAST_MS);
  return { uur: d.getUTCHours(), datum: d.toISOString().slice(0, 10) };
};
const volgende = (datum: string) => new Date(Date.parse(datum) + 86400_000).toISOString().slice(0, 10);

/** Die mees algemene waarde (gelykop → die eerste een). */
function modus(lys: string[]): string | undefined {
  const tel = new Map<string, number>();
  for (const x of lys) tel.set(x, (tel.get(x) ?? 0) + 1);
  let beste: string | undefined, n = 0;
  for (const [x, c] of tel) if (c > n) [beste, n] = [x, c];
  return beste;
}

export function vanMet(antwoord: MetAntwoord, nu: Date): WeerData | null {
  const rye = antwoord?.properties?.timeseries ?? [];
  const nuMs = nu.getTime();
  // Huidige uur: die laaste ry wat nie in die toekoms is nie (MET begin by die lopende uur)
  const huidig = [...rye].reverse().find((r) => Date.parse(r.time) <= nuMs) ?? rye[0];
  const t = huidig?.data.instant.details.air_temperature;
  if (!huidig || t == null) return null;

  const vandag = sast(nu.toISOString()).datum;
  const môre = volgende(vandag);
  const dag = rye.filter((r) => {
    const s = sast(r.time);
    return s.datum === vandag && s.uur >= 6 && s.uur < 18 && Date.parse(r.time) >= Date.parse(huidig.time);
  });
  const nag = rye.filter((r) => {
    const s = sast(r.time);
    return (s.datum === vandag && s.uur >= 18) || (s.datum === môre && s.uur < 6);
  });
  const temps = (lys: Ry[]) =>
    lys.map((r) => r.data.instant.details.air_temperature).filter((x): x is number => typeof x === "number");

  const dagTemps = temps(dag);
  const nagTemps = temps(nag);
  const hoog = dagTemps.length ? Math.max(t, ...dagTemps) : null;
  const laag = nagTemps.length ? Math.min(...nagTemps) : null;

  // Toestand: die oorheersende simbool oor die res van die dag (anders nou)
  const dagSimbool = modus(dag.map(simbool).filter((x): x is string => !!x)) ?? simbool(huidig) ?? "clearsky_day";
  let w = kaartSimbool(dagSimbool);
  const maksWind = Math.max(huidig.data.instant.details.wind_speed ?? 0, ...dag.map((r) => r.data.instant.details.wind_speed ?? 0));
  if (maksWind >= WINDERIG_MS && w.ikoon !== "reen" && w.ikoon !== "storm")
    w = { ...w, ikoon: "wind", en: "Windy", af: "Winderig" };

  const nagSimbool = modus(nag.map(simbool).filter((x): x is string => !!x));
  const n = nagSimbool ? kaartSimbool(nagSimbool) : null;

  return {
    datum: vandag,
    huidig: Math.round(t),
    hoog: hoog == null ? null : Math.round(hoog),
    laag: laag == null ? null : Math.round(laag),
    toestand_en: w.en,
    toestand_af: w.af,
    vanaand_en: n?.nag_en ?? "",
    vanaand_af: n?.nag_af ?? "",
    ikoon: w.ikoon,
  };
}

/** Bediener-kant: haal en kas 30 min. Gee null by enige fout — die blad val
 *  dan terug op leë velde en die skermskoot-oplaai. */
export async function haalSeepuntWeer(): Promise<WeerData | null> {
  try {
    const res = await fetch(
      `https://api.met.no/weatherapi/locationforecast/2.0/complete?lat=${SEEPUNT.lat}&lon=${SEEPUNT.lon}`,
      {
        headers: { "user-agent": "PromenaderWeer/1.0 https://hq.buitelyn.com" },
        next: { revalidate: 1800 },
      }
    );
    if (!res.ok) return null;
    return vanMet((await res.json()) as MetAntwoord, new Date());
  } catch {
    return null;
  }
}
