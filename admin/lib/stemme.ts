/* Die stemme wat NIBS kan gebruik.

   Die ID's woon HIER en nie in die kliënt nie: 'n ElevenLabs-ID in die
   blaaier laat enigiemand met die blad oop die kwota teen enige stem bestee.
   Die blaaier stuur 'n naam; hierdie lêer maak dit 'n ID.

   Om 'n stem by te voeg is EEN reël in stemme() — die kieser op die blad lees
   sy opsies hieruit, dus is daar niks anders om by te werk nie. */

/* Waarom 'n funksie en nie 'n konstante nie: Alida se ID kom uit die omgewing,
   en 'n `const X = process.env.Y` op module-vlak lees die waarde die oomblik
   wanneer die module INGEVOER word. Is die omgewing op daardie oomblik nog nie
   gestel nie, vries die leë string vas en elke latere oproep kry "". Binne die
   funksie word dit by elke oproep gelees. */
function stemme(): Record<string, string> {
  return {
    /* Alida is Buitelyn se verstek — die oorsigte, briefings en oudio-studio
       praat almal met haar. Sy kom uit die omgewing sodat 'n rotasie nie 'n
       ontplooiing verg nie.

       Let wel: dis DIESELFDE stem as Koedoe se "Rachel" (aD6riP1btT197c6dACmy,
       ElevenLabs se "Rachel M – Pro British Radio Presenter"), wat daar die
       resepte lees. Een inskrywing, nie twee — Piet se keuse om haar hier
       Alida te hou. */
    Alida: process.env.ELEVENLABS_VOICE_ID ?? "",

    /* Koedoe se huisstemme. Die doel langs elkeen is waarvoor Koedoe hom
       gebruik; in NIBS mag jy enigeen kies. */
    Gerhard: "dSByRdUbTGloB7TFA1qD", // Brood + verstek: woordspel, leer
    Sarie: "h2dQOVyUfIDqY2whPOMo", // Nuus, 07:00 en 18:30
    Seuna: "34lPwSZ54D8fWbX1aHzk", // Sport
    Britney: "kPzsL2i3teMYv0FxEYQ6", // Weer
    Lanie: "EQu48Nbp4OqDxsnYh27f", // nog nie toegewys nie

    Akker: "LG95yZDEHg6fCZdQjLqj",

    /* AP se eie stem: 'n kloon op die Buitelyn-admin-rekening. Dieselfde stem
       as die Jaaroorsig-films. Hy praat NET goed met sy eie resep (onder). */
    Appel: APPEL_ID,
  };
}

const APPEL_ID = "jlCIzygpALnZuipbtrmo";

/** Hoe ElevenLabs 'n stem moet lees. Die warm-up anker die taal en word met
 *  die timestamps presies uitgesny; `marge` is hoeveel sekondes voor die eerste
 *  regte letter die snit val. */
export type Resep = {
  voiceId: string;
  model: "eleven_v3" | "eleven_v4";
  taal?: "af";
  warmup: string;
  marge: number;
  stability?: number;
  /** Teiken-luidheid (LUFS) ná die opname, of niks om dit te los soos dit kom. */
  lufs?: number;
};

/** Naam → ID. Onbekend of niks → Alida.
 *
 *  Die terugval is opsetlik stil: 'n onbekende naam behoort 'n hoorbaar
 *  verkeerde stem te gee eerder as 'n mislukte generasie. */
export function kiesStem(naam?: string): string {
  const kaart = stemme();
  return (naam ? kaart[naam] : undefined) ?? kaart.Alida;
}

/** Naam → volle resep.
 *
 *  Appel kry Piet se blinde keuse van 27 Nov (9 takes): eleven_v4 +
 *  language_code af + "Ag, ek gesels…" as warm-up, gesny 0,20s voor die teks,
 *  sonder voice_settings, en ná die opname met loudnorm gelig. Op v3 klink hy
 *  "weird". Die ander stemme bly op die v3-resep wat hulle nog altyd gehad het. */
export function kiesResep(naam?: string): Resep {
  const voiceId = kiesStem(naam);
  if (voiceId === APPEL_ID)
    return {
      voiceId,
      model: "eleven_v4",
      taal: "af",
      warmup: "Ag, ek gesels sommer net lekker met jou. ",
      marge: 0.2,
      /* v4 lees ±8 LU sagter as Alida (gemeet: −23 teen −14 LUFS). Die
         teiken is Alida se −14, maar Appel se pieke laat net ±2 dB kopruimte,
         dus land loudnorm laer: gemeet op 40s −16,7 LUFS, piek −1,8 dBFS
         (teiken −16 het −17,6 gegee). Nader as dit kom hy net met 'n
         kompressor, en dit druk sy klank plat. */
      lufs: -14,
    };
  return { voiceId, model: "eleven_v3", warmup: "Ek praat Afrikaans. ", marge: 0.08, stability: 0.5 };
}

/** Die name wat die kieser wys. Slegs name — nooit ID's — gaan kliënt toe.
 *  Die name hang nie van die omgewing af nie, dus is een keer lees veilig. */
export const STEM_NAME = Object.keys(stemme());
