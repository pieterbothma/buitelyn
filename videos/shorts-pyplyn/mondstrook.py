"""Wie praat? Gesig-uitsnitte van albei sprekers oor tyd in een prent: bo = die linkse spreker,
onder = die regse. Kyk wie se mond beweeg. probe.mjs en greep.mjs se spreker-etikette is 'n
skatting — op 2026-10-07 het albei JB se hele antwoord as AP gemerk; hierdie strook het dit gevang.
   python3 mondstrook.py <uit.jpg> <links_x,y> <regs_x,y> t1 t2 ...   (bron-pixels, gesig-middel)
Kry die gesig-middels uit 'n raam (ffmpeg -ss t -i episode.mp4 -frames:v 1) of uit skootlys.py."""
import os, subprocess, sys
from PIL import Image, ImageDraw
uit, links, regs, *tye = sys.argv[1:]
links = [int(v) for v in links.split(",")]; regs = [int(v) for v in regs.split(",")]
S, K = 300, 200
os.makedirs("mond", exist_ok=True)
doek = Image.new("RGB", (K * len(tye), K * 2 + 30), "white")
d = ImageDraw.Draw(doek)
for i, t in enumerate(tye):
    p = f"mond/f{t}.jpg"
    subprocess.run(["ffmpeg", "-v", "error", "-ss", t, "-i", "episode.mp4", "-frames:v", "1", p, "-y"], check=True)
    im = Image.open(p)
    for r, (cx, cy) in enumerate((links, regs)):
        c = im.crop((cx - S // 2, cy - S // 2 + 40, cx + S // 2, cy + S // 2 + 40)).resize((K, K))
        doek.paste(c, (i * K, r * K))
    d.text((i * K + 6, 2 * K + 8), t, fill="black")
doek.save(uit)
print(uit)
