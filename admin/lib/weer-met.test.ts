import { describe, expect, it } from "vitest";
import { kaartSimbool, vanMet, type MetAntwoord } from "./weer-met";
import { MAKS_TOESTAND } from "./weer";

/** Uurlikse rye vanaf `begin` (UTC), met temperatuur/wind/simbool per uur. */
function reeks(begin: string, ure: [number, number, string][]): MetAntwoord {
  return {
    properties: {
      timeseries: ure.map(([t, w, s], i) => ({
        time: new Date(Date.parse(begin) + i * 3600_000).toISOString().replace(".000", ""),
        data: { instant: { details: { air_temperature: t, wind_speed: w } }, next_1_hours: { summary: { symbol_code: s } } },
      })),
    },
  };
}

describe("kaartSimbool", () => {
  it("maps MET codes to icon and words", () => {
    expect(kaartSimbool("clearsky_day")).toMatchObject({ ikoon: "son", en: "Sunny", af: "Sonnig" });
    expect(kaartSimbool("partlycloudy_night")).toMatchObject({ ikoon: "son-wolk", af: "Deels bewolk" });
    expect(kaartSimbool("lightrainshowers_day")).toMatchObject({ ikoon: "reen", en: "Showers" });
    expect(kaartSimbool("heavyrainandthunder")).toMatchObject({ ikoon: "storm" });
    expect(kaartSimbool("fog")).toMatchObject({ ikoon: "mis", af: "Mis" });
  });
  it("keeps every label within the card's limits", () => {
    const kodes = ["clearsky", "fair", "partlycloudy", "cloudy", "fog", "rain", "lightrain", "heavyrain", "rainshowers", "rainandthunder", "snow"];
    for (const k of kodes) {
      const w = kaartSimbool(k);
      expect(w.en.length).toBeLessThanOrEqual(MAKS_TOESTAND);
      expect(w.af.length).toBeLessThanOrEqual(MAKS_TOESTAND);
      expect(w.nag_en.length).toBeLessThanOrEqual(28);
      expect(w.nag_af.length).toBeLessThanOrEqual(28);
    }
  });
});

describe("vanMet", () => {
  // 30 Nov 05:00 UTC = 07:00 SAST; 24 hours of data
  const ure: [number, number, string][] = Array.from({ length: 24 }, (_, i) => {
    const sastUur = (7 + i) % 24;
    const temp = sastUur >= 7 && sastUur <= 17 ? 18 + Math.min(sastUur - 7, 5) : 15 + (sastUur === 3 ? -1 : 0);
    const sim = sastUur >= 18 || sastUur < 6 ? "clearsky_night" : "clearsky_day";
    return [temp, 6, sim];
  });

  it("reads now, today's high, tonight's low and conditions in SAST", () => {
    const w = vanMet(reeks("2026-11-30T05:00:00Z", ure), new Date("2026-11-30T05:40:00Z"))!;
    expect(w).toMatchObject({
      datum: "2026-11-30",
      huidig: 18,
      hoog: 23,
      laag: 14,
      toestand_en: "Sunny",
      toestand_af: "Sonnig",
      vanaand_en: "Clear tonight",
      vanaand_af: "Helder vanaand",
      ikoon: "son",
    });
  });

  it("calls a dry, blowing day windy", () => {
    const winderig = ure.map(([t, , s]) => [t, 13, s] as [number, number, string]);
    const w = vanMet(reeks("2026-11-30T05:00:00Z", winderig), new Date("2026-11-30T05:10:00Z"))!;
    expect(w).toMatchObject({ ikoon: "wind", toestand_en: "Windy", toestand_af: "Winderig" });
  });

  it("does not let wind hide rain", () => {
    const nat = ure.map(([t]) => [t, 14, "rain"] as [number, number, string]);
    expect(vanMet(reeks("2026-11-30T05:00:00Z", nat), new Date("2026-11-30T05:10:00Z"))!.ikoon).toBe("reen");
  });

  it("returns null on an empty or broken response", () => {
    expect(vanMet({ properties: { timeseries: [] } }, new Date())).toBeNull();
    expect(vanMet({} as MetAntwoord, new Date())).toBeNull();
  });
});
