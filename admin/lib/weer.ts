/* Promenader weer-video — gedeelde tipes en die spec wat assets/weer/weer_video.py
   verwag. Kliënt-veilig (geen node-invoere nie): die studio bou die spec in die
   blaaier, die roete valideer dieselfde vorm voordat dit na die sandbox gaan. */

export const IKONE = [
  { waarde: "son", naam: "Son" },
  { waarde: "son-wolk", naam: "Son en wolk" },
  { waarde: "wolk", naam: "Bewolk" },
  { waarde: "reen", naam: "Reën" },
  { waarde: "storm", naam: "Donderstorm" },
  { waarde: "wind", naam: "Wind" },
  { waarde: "mis", naam: "Mis" },
] as const;
export type Ikoon = (typeof IKONE)[number]["waarde"];

export const MUSIEK = [
  { leer: "musiek-sonnig.mp3", naam: "Sonnig" },
  { leer: "musiek-lewendig.mp3", naam: "Lewendig" },
  { leer: "musiek-rustig.mp3", naam: "Rustig" },
  { leer: "musiek-reen.mp3", naam: "Reën" },
] as const;
export type Musiek = (typeof MUSIEK)[number]["leer"];

export type Taal = "en" | "af";
export type Ink = "swart" | "wit";

/** Wat Gemini uit die skermskoot lees — albei tale, sodat die taalskakelaar
 *  niks hoef te hervertaal nie. AP kan elke veld redigeer voor die render. */
export type WeerData = {
  datum: string; // YYYY-MM-DD
  huidig: number;
  hoog: number | null;
  laag: number | null;
  toestand_en: string;
  toestand_af: string;
  vanaand_en: string;
  vanaand_af: string;
  ikoon: Ikoon;
};

export type FotoSpec = { pad: string; fx: number; fy: number };

/** Presies die JSON wat weer_video.py lees. */
export type VideoSpec = {
  datum_teks: string;
  huidig: number;
  toestand: string;
  hoog: string;
  laag: string;
  vanaand: string;
  ikoon: Ikoon;
  ink: Ink;
  musiek: Musiek;
  fotos: FotoSpec[];
};

const DAE = {
  en: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
  af: ["Sondag", "Maandag", "Dinsdag", "Woensdag", "Donderdag", "Vrydag", "Saterdag"],
};
const MAANDE = {
  en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
  af: ["Januarie", "Februarie", "Maart", "April", "Mei", "Junie", "Julie", "Augustus", "September", "Oktober", "November", "Desember"],
};

/** "Monday 30 November" / "Maandag 30 November". Hardgekodeer eerder as Intl:
 *  ICU se Afrikaanse maandname wissel tussen platforms (hoofletters), en die
 *  video moet in die blaaier en op die bediener dieselfde lees. */
export function datumTeks(iso: string, taal: Taal): string {
  const [j, m, d] = iso.split("-").map(Number);
  const dag = new Date(Date.UTC(j, m - 1, d)).getUTCDay();
  return `${DAE[taal][dag]} ${d} ${MAANDE[taal][m - 1]}`;
}

export function vandagSast(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Johannesburg" }).format(new Date());
}

export function bouSpec(
  w: WeerData,
  taal: Taal,
  ink: Ink,
  musiek: Musiek,
  fotos: FotoSpec[]
): VideoSpec {
  const af = taal === "af";
  return {
    datum_teks: datumTeks(w.datum, taal),
    huidig: Math.round(w.huidig),
    toestand: (af ? w.toestand_af : w.toestand_en).trim(),
    hoog: w.hoog == null ? "" : `${af ? "Hoog" : "High"} ${Math.round(w.hoog)}°`,
    laag: w.laag == null ? "" : `${af ? "Laag" : "Low"} ${Math.round(w.laag)}°`,
    vanaand: (af ? w.vanaand_af : w.vanaand_en).trim(),
    ikoon: w.ikoon,
    ink,
    musiek,
    fotos,
  };
}

const IKOON_STEL = new Set<string>(IKONE.map((i) => i.waarde));
const MUSIEK_STEL = new Set<string>(MUSIEK.map((m) => m.leer));
export const MAKS_TOESTAND = 14; // die ikoon staan langs dié ry
export const MAKS_TEKS = 28; // weer_video.py krimp lang rye om in die regterkolom te pas

/** Bediener-kant wag: 'n spec uit die blaaier word nooit blind vertrou nie. */
export function valideerSpec(x: unknown, fotoTal: number): { spec: VideoSpec } | { fout: string } {
  if (!x || typeof x !== "object") return { fout: "ongeldige spec" };
  const s = x as Record<string, unknown>;
  const str = (k: string, maks = MAKS_TEKS) =>
    typeof s[k] === "string" && (s[k] as string).length <= maks;
  if (!str("datum_teks", 40)) return { fout: "datum ontbreek" };
  if (typeof s.huidig !== "number" || !Number.isFinite(s.huidig) || Math.abs(s.huidig) > 60)
    return { fout: "temperatuur moet 'n getal wees" };
  if (!str("toestand", MAKS_TOESTAND))
    return { fout: `Die toestand is te lank (maks ${MAKS_TOESTAND} karakters)` };
  for (const k of ["hoog", "laag", "vanaand"])
    if (!str(k)) return { fout: `"${k}" is te lank (maks ${MAKS_TEKS} karakters)` };
  if (!IKOON_STEL.has(String(s.ikoon))) return { fout: "onbekende ikoon" };
  if (s.ink !== "swart" && s.ink !== "wit") return { fout: "onbekende ink" };
  if (!MUSIEK_STEL.has(String(s.musiek))) return { fout: "onbekende musiek" };
  if (!Array.isArray(s.fotos) || s.fotos.length !== fotoTal || fotoTal < 1 || fotoTal > 3)
    return { fout: "1 tot 3 foto's" };
  const fotos: FotoSpec[] = [];
  for (const [i, f] of (s.fotos as Record<string, unknown>[]).entries()) {
    const fx = Number(f?.fx), fy = Number(f?.fy);
    if (!(fx >= 0 && fx <= 1 && fy >= 0 && fy <= 1)) return { fout: "ongeldige fokuspunt" };
    fotos.push({ pad: `foto${i}.jpg`, fx, fy }); // paaie word hier gestel, nooit uit die blaaier nie
  }
  return { spec: { ...(s as unknown as VideoSpec), fotos } };
}
