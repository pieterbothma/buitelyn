import { describe, expect, it } from "vitest";
import { execFileSync, spawnSync } from "node:child_process";
import ffmpegPad from "ffmpeg-static";
import { normaliseerMp3 } from "./luidheid";

const FFMPEG = ffmpegPad as string;

/* A 3 s, very soft 440 Hz tone, made by the same ffmpeg the route ships. */
function sagteToon(): Buffer {
  return execFileSync(FFMPEG, [
    "-v", "error", "-f", "lavfi", "-i", "sine=f=440:d=3", "-af", "volume=-27dB",
    "-ac", "1", "-c:a", "libmp3lame", "-b:a", "128k", "-f", "mp3", "pipe:1",
  ]);
}

function meet(mp3: Buffer): { i: number; piek: number } {
  const t = spawnSync(FFMPEG, ["-hide_banner", "-f", "mp3", "-i", "pipe:0", "-af", "ebur128=peak=true", "-f", "null", "-"], {
    input: mp3,
  }).stderr.toString();
  return {
    i: Number(/\n\s+I:\s+(-?[\d.]+) LUFS/.exec(t)?.[1]),
    piek: Number(/\n\s+Peak:\s+(-?[\d.]+) dBFS/.exec(t)?.[1]),
  };
}

describe("normaliseerMp3", () => {
  it("lig 'n sagte opname na die teiken-luidheid sonder om te knip", async () => {
    const sag = sagteToon();
    expect(meet(sag).i).toBeLessThan(-25);
    const m = meet(await normaliseerMp3(sag, { lufs: -14 }));
    expect(m.i).toBeGreaterThan(-15.5);
    expect(m.i).toBeLessThan(-12.5);
    expect(m.piek).toBeLessThanOrEqual(-1);
  });

  it("gee die oorspronklike terug as ffmpeg nie die lêer kan lees nie", async () => {
    const vrot = Buffer.from("dis nie 'n mp3 nie");
    expect(await normaliseerMp3(vrot, { lufs: -14 })).toBe(vrot);
  });
});
