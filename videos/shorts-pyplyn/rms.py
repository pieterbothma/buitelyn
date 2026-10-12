"""RMS-omhulsel per 50ms — waar 'n snitpunt WERKLIK kan val. Gemini se woord- en reël-tye is
0,35-2s af by snitpunte (2026-10-07); hierdie meting is op die monster af. Soek 'n dip
(onder ~-38 dB) tussen die laaste woord wat in moet en die eerste wat uit moet, en toets
hom dan met naat.mjs.
   python3 rms.py a b [a b ...]"""
import sys, subprocess, array, math
args = list(map(float, sys.argv[1:]))
for a, b in zip(args[::2], args[1::2]):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-ss", str(a), "-t", str(b - a), "-i", "bron.m4a",
                          "-ac", "1", "-ar", "16000", "-f", "s16le", "-"], capture_output=True).stdout
    s = array.array("h", raw)
    n = 800
    print(f"--- {a}-{b}")
    for i in range(0, len(s) - n + 1, n):
        blok = s[i:i + n]
        r = math.sqrt(sum(x * x for x in blok) / n)
        db = 20 * math.log10(max(r, 1) / 32768)
        print(f"{a + i / 16000:8.2f} {db:6.1f} {'#' * max(0, int((db + 60) / 1.5))}")
