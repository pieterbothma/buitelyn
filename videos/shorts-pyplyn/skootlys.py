"""Watter soort episode is dit? Per bron-skoot: 3 rame (25/50/75%), Vision-gesigte, en 'n
uitleg-tipe (close / wyd / klein / broll), plus die persentasie van die episode per tipe.
Loop dit voor jy shorts kies: 'n onderhoud se wye tweeskoot vra sprekers.json (skote.mjs volg
die spreker), 'n solo-episode nie. Die gesig-x'e is ook mondstrook.py se insette.
   python3 skootlys.py            -> skootlys.json (maak bron-snitte.txt en skote/gesig self)"""
import json, os, subprocess
P = os.path.dirname(os.path.abspath(__file__))
DUUR = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of",
                             "default=nw=1:nk=1", "episode.mp4"], capture_output=True, text=True, check=True).stdout)
if not os.path.exists("bron-snitte.txt"):   # dieselfde drempel as skote.mjs
    r = subprocess.run(["ffmpeg", "-v", "info", "-i", "episode.mp4", "-an", "-vf", "select='gt(scene,0.3)',showinfo",
                        "-f", "null", "-"], capture_output=True, text=True).stderr
    open("bron-snitte.txt", "w").write("".join(l.split("pts_time:")[1].split()[0] + "\n" for l in r.splitlines() if "pts_time:" in l))
if not os.path.exists("skote/gesig"):
    os.makedirs("skote", exist_ok=True)
    subprocess.run(["swiftc", "-O", f"{P}/gesig.swift", "-o", "skote/gesig"], check=True)
os.makedirs("skootrame", exist_ok=True)
snitte = [0.0] + [float(x) for x in open('bron-snitte.txt') if x.strip()] + [DUUR]
skote, rame = [], []
for a, b in zip(snitte, snitte[1:]):
    if b - a < 0.3: continue
    for f in (0.25, 0.5, 0.75):
        t = a + (b - a) * f
        p = f"skootrame/{t:08.2f}.jpg"
        if not os.path.exists(p):
            subprocess.run(["ffmpeg", "-v", "error", "-ss", f"{t:.2f}", "-i", "episode.mp4", "-frames:v", "1", "-vf", "scale=640:-1", p, "-y"], check=True)
        rame.append((a, b, p))
uit = subprocess.run(["skote/gesig"] + [p for _, _, p in rame], capture_output=True, text=True, check=True).stdout.strip().split("\n")
per = {}
for (a, b, p), r in zip(rame, uit):
    g = [x for x in json.loads(r)["gesigte"] if x["w"] >= 0.03]
    per.setdefault((a, b), []).append(g)
for (a, b), lys in per.items():
    mid = lys[1]
    if not mid: mid = max(lys, key=len)
    mid = sorted(mid, key=lambda x: x["x"])
    if not mid: tipe = "broll"
    elif len(mid) >= 2 and max(x["w"] for x in mid) < 0.12: tipe = "wyd"
    elif max(x["w"] for x in mid) >= 0.12: tipe = "close"
    else: tipe = "klein"
    skote.append({"a": round(a, 2), "b": round(b, 2), "tipe": tipe,
                  "x": [round(x["x"], 2) for x in mid], "w": [round(x["w"], 3) for x in mid]})
json.dump(skote, open("skootlys.json", "w"), indent=0)
tot = {}
for s in skote: tot[s["tipe"]] = tot.get(s["tipe"], 0) + s["b"] - s["a"]
print({k: f"{v/DUUR*100:.0f}%" for k, v in tot.items()})
for s in skote: print(f"{s['a']:7.1f}-{s['b']:7.1f} {s['b']-s['a']:5.1f}s {s['tipe']:6s} x={s['x']} w={s['w']}")
