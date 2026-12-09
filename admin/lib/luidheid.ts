import { spawn } from "node:child_process";
import ffmpegPad from "ffmpeg-static";

/* Bring an MP3 to a target loudness with ffmpeg's loudnorm (EBU R128).

   eleven_v4 reads ~8 LU softer than the v3 voices, and Appel is peaky
   (peaks at -3 dBFS while 8 LU too quiet), so plain gain would clip.
   loudnorm raises the level AND holds the true peak under `piek`. On a peaky
   voice it lands ~0.5-1 LU under the target rather than squash the peaks.

   If ffmpeg is missing or fails, the original MP3 comes back unchanged:
   a softer file beats a failed generation. */
export async function normaliseerMp3(
  mp3: Buffer,
  { lufs, piek = -1.5 }: { lufs: number; piek?: number }
): Promise<Buffer> {
  if (!ffmpegPad) return mp3;
  try {
    return await new Promise<Buffer>((klaar, faal) => {
      const p = spawn(ffmpegPad as string, [
        "-hide_banner", "-loglevel", "error",
        "-f", "mp3", "-i", "pipe:0",
        "-af", `loudnorm=I=${lufs}:TP=${piek}:LRA=11`,
        "-ar", "44100", "-ac", "1",
        "-c:a", "libmp3lame", "-b:a", "128k",
        "-f", "mp3", "pipe:1",
      ]);
      const uit: Buffer[] = [];
      let fout = "";
      p.stdout.on("data", (d: Buffer) => uit.push(d));
      p.stderr.on("data", (d: Buffer) => (fout += d));
      p.on("error", faal);
      p.on("close", (kode) =>
        kode === 0 && uit.length ? klaar(Buffer.concat(uit)) : faal(new Error(`ffmpeg ${kode}: ${fout.slice(0, 200)}`))
      );
      p.stdin.on("error", () => {}); // ffmpeg can close stdin early on a bad file; 'close' reports it
      p.stdin.end(mp3);
    });
  } catch (e) {
    console.error("normaliseerMp3:", e);
    return mp3;
  }
}
