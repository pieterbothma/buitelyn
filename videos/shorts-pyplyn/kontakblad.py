"""Kyk na die pixels voor iets afgelewer word: per short 5 rame (begin, 30%, 60%, net voor die einde,
en die uitro) in 'n ry, 5 shorts per blad. Lees elke blad: raam (wie is in die venster?), die
borg-pil en woordmerk bo, die onderskrifte, die bron se watermerk (heel of weg, nooit half), en
die uitro. 'n Skoon render bewys niks; dit is waar 'n half-gesnyde watermerk gevang word.
   python3 kontakblad.py [shorts/*.mp4]     -> toets/blad-0.jpg, blad-1.jpg, …"""
import glob, os, subprocess, sys
from PIL import Image, ImageDraw
UITRO = 3.6   # karaoke.py se UITRO_S
lêers = sys.argv[1:] or sorted(glob.glob("shorts/*.mp4"))
os.makedirs("toets", exist_ok=True)
duur = lambda f: float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of",
                                       "default=nw=1:nk=1", f], capture_output=True, text=True).stdout)
W, H = 180, 320
for g in range(0, len(lêers), 5):
    groep = lêers[g:g + 5]
    doek = Image.new("RGB", (W * 5 + 150, H * len(groep)), "white"); d = ImageDraw.Draw(doek)
    for r, f in enumerate(groep):
        k = duur(f) - UITRO
        for c, t in enumerate([0.4, k * 0.3, k * 0.6, k - 1.0, k + 1.5]):
            p = f"toets/s{g // 5}{r}{c}.jpg"
            subprocess.run(["ffmpeg", "-v", "error", "-ss", f"{t:.2f}", "-i", f, "-frames:v", "1", "-vf", f"scale={W}:{H}", p, "-y"], check=True)
            doek.paste(Image.open(p), (150 + c * W, r * H))
        d.text((6, r * H + 8), os.path.basename(f)[:20], fill="black")
    doek.save(f"toets/blad-{g // 5}.jpg", quality=85)
    print(f"toets/blad-{g // 5}.jpg")
