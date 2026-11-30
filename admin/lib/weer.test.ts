import { describe, expect, it } from "vitest";
import { bouSpec, datumTeks, valideerSpec, type WeerData } from "./weer";

const w: WeerData = {
  datum: "2026-11-30",
  huidig: 18,
  hoog: 23,
  laag: 15,
  toestand_en: "Sunny",
  toestand_af: "Sonnig",
  vanaand_en: "Clear tonight",
  vanaand_af: "Helder vanaand",
  ikoon: "son",
};

describe("datumTeks", () => {
  it("formats both languages", () => {
    expect(datumTeks("2026-11-30", "en")).toBe("Monday 30 November");
    expect(datumTeks("2026-11-30", "af")).toBe("Maandag 30 November");
    expect(datumTeks("2027-01-01", "af")).toBe("Vrydag 1 Januarie");
  });
});

describe("bouSpec", () => {
  it("builds the approved 30 Nov card", () => {
    const s = bouSpec(w, "en", "swart", "musiek-sonnig.mp3", [{ pad: "x", fx: 0.25, fy: 0.5 }]);
    expect(s).toMatchObject({
      datum_teks: "Monday 30 November",
      huidig: 18,
      toestand: "Sunny",
      hoog: "High 23°",
      laag: "Low 15°",
      vanaand: "Clear tonight",
    });
  });
  it("uses Afrikaans labels and drops a missing low", () => {
    const s = bouSpec({ ...w, laag: null }, "af", "wit", "musiek-reen.mp3", []);
    expect(s.hoog).toBe("Hoog 23°");
    expect(s.laag).toBe("");
    expect(s.toestand).toBe("Sonnig");
  });
});

describe("valideerSpec", () => {
  const goed = bouSpec(w, "en", "swart", "musiek-sonnig.mp3", [{ pad: "../../etc/passwd", fx: 0.2, fy: 0.4 }]);
  it("accepts a good spec and resets photo paths", () => {
    const r = valideerSpec(goed, 1);
    expect("spec" in r && r.spec.fotos[0].pad).toBe("foto0.jpg");
  });
  it("rejects unknown music, icon and text that won't fit", () => {
    expect(valideerSpec({ ...goed, musiek: "../x.mp3" }, 1)).toHaveProperty("fout");
    expect(valideerSpec({ ...goed, ikoon: "tornado" }, 1)).toHaveProperty("fout");
    expect(valideerSpec({ ...goed, vanaand: "x".repeat(40) }, 1)).toHaveProperty("fout");
  });
  it("rejects a photo-count mismatch and bad focus", () => {
    expect(valideerSpec(goed, 2)).toHaveProperty("fout");
    expect(valideerSpec({ ...goed, fotos: [{ fx: 2, fy: 0 }] }, 1)).toHaveProperty("fout");
  });
});
