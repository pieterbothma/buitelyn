"""Stiltes naby gegewe tye (venster ±2,5s), op twee drempels. Maak stiltes.txt self die eerste keer.
-35dB/0,35s = regte pouses tussen sinne. -30dB/0,12s vang meer, maar ook die sluiting BINNE 'n
woordpaar ("sets‿bou", 2026-10-05) — 'n kort stilte is 'n kandidaat vir rms.py, nie 'n snitpunt nie.
   python3 stil.py t1 t2 ..."""
import os, re, subprocess, sys
DREMPELS = (("-35dB", 0.35), ("-30dB", 0.12))
if not os.path.exists("stiltes.txt"):
    with open("stiltes.txt", "w") as uit:
        for n, d in DREMPELS:
            r = subprocess.run(["ffmpeg", "-v", "info", "-i", "bron.m4a", "-af", f"silencedetect=n={n}:d={d}",
                                "-f", "null", "-"], capture_output=True, text=True).stderr
            uit.write(f"## {n}/{d}s\n" + "".join(l + "\n" for l in r.splitlines() if "silence_" in l))
lyne = open("stiltes.txt").read().split("## ")
for blok in lyne[1:]:
    kop, *rest = blok.split("\n")
    st = [float(m) for m in re.findall(r"silence_start: ([\d.]+)", blok)]
    en = [float(m) for m in re.findall(r"silence_end: ([\d.]+)", blok)]
    for t in map(float, sys.argv[1:]):
        hier = [(a, b) for a, b in zip(st, en) if b > t - 2.5 and a < t + 2.5]
        print(f"{kop:14s} t={t:7.1f}: " + "  ".join(f"{a:.2f}–{b:.2f}" for a, b in hier))
