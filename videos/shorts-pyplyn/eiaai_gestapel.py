#!/usr/bin/env python3
"""Ei-Aai-short uit 'n VIDEOGESPREK: twee sprekers onder mekaar, onderskrifte tussen hulle.

Die derde suster. karaoke.py sny een 9:16-venster om AP se gesig; eiaai.py BOU 'n
raam vir 'n klank-episode. Hierdie een is vir 'n Ei-Aai-episode wat as 'n
videogesprek opgeneem is — twee panele langs mekaar in 16:9. Een 9:16-venster
kan net een van die twee wys, maar elke paneel is 'n vaste kassie, so 'n VASTE
snit per paneel werk die hele episode deur. Hulle word gestapel:

    spreker bo (1080x860)  ->  onderskrif-baan (200)  ->  spreker onder (1080x860)

Die baan is die enigste plek wat geen gesig bedek nie en buite albei platforms
se oorlegsels bly. Die onderste spreker se snit begin laer in sy paneel sodat
sy gesig bo die onderste ~400px (byskrif/gebruikersnaam) sit.

Alles stroom-op is gedeel en onaangeraak: transkribeer.mjs, woordtye.py, en
eiaai.py se lettertipe, kleure en uitro.

Loop in die werkgids, met gestapel.json daar:
    {"bron": "episode.mp4", "klank": "audio.mp3",
     "transkripsie": "transkripsie-sekondes.json",
     "bo":    {"snit": [x, y, w, h], "naam": "APPEL"},
     "onder": {"snit": [x, y, w, h], "naam": "GYS"},
     "shorts": [{"naam": "01-Iets", "begin": 201.05, "einde": 300.0}]}
Die snit se w:h moet 1080:860 wees (1,256). "klank" en die transkripsie moet op
dieselfde tydlyn as "bron" wees.

    python3 eiaai_gestapel.py          # almal
    python3 eiaai_gestapel.py 1        # net indeks 1
"""
import json, os, re, subprocess, sys
from PIL import Image, ImageDraw

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import eiaai
from eiaai import W, H, GROND, MAG, CYA, WIT, DOF, WOORDMERK, UITRO_S, _font, uitro_kaart
from woordtye import woordtye
from karaoke import blokke_van

VAK_H = 860
BAAN_Y, BAAN_H = 860, 200
ONDER_Y = BAAN_Y + BAAN_H
GROOTTE_MAKS = 104
TWEE_REELS_ONDER = 70    # soos eiaai.py: krimp een reël verder as dit, breek eerder in twee
TWEE_REELS_MAKS = 82     # twee reëls moet in 200px pas
KOLOM = 960
VOORSPRONG = 0.08

# Gemini hou "uh/um" in, en in 'n ingebrande onderskrif lees dit soos 'n fout.
STOPWOORD = re.compile(r"^(uh|um|uhm)[,.!?]*$", re.I)


def teken(blok, aktief, pad):
    """Een karaoke-toestand in die baan, vertikaal GESENTREER op hoofletterhoogte.

    eiaai.py teken bo-belyn (y=20) in 'n baan van 240. Hier sit die teks in 'n
    gekleurde strook, so 'n bo-belynde reël sou laag-los lyk. Die middel word
    op die HOOFLETTER gemeet, nie op die teks se bbox nie: 'n komma daal onder
    die basislyn, en 'n bbox-middel sou die reël tussen blokke laat spring.
    """
    im = Image.new("RGBA", (W, BAAN_H), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    woorde = [w["w"].upper() for w in blok]
    g, gap = eiaai._pas(d, woorde, KOLOM, GROOTTE_MAKS)
    reels = [list(range(len(woorde)))]
    if g < TWEE_REELS_ONDER and len(woorde) > 1:
        beste = None
        f_toets = _font(TWEE_REELS_MAKS)
        for n in range(1, len(woorde)):
            g2 = min(eiaai._pas(d, woorde[:n], KOLOM, TWEE_REELS_MAKS)[0],
                     eiaai._pas(d, woorde[n:], KOLOM, TWEE_REELS_MAKS)[0])
            wb = abs(d.textlength(" ".join(woorde[:n]), font=f_toets)
                     - d.textlength(" ".join(woorde[n:]), font=f_toets))
            if beste is None or (g2, -wb) > (beste[0], -beste[2]):
                beste = (g2, n, wb)
        if beste[0] > g:
            g, n = beste[0], beste[1]
            gap = int(g * 0.22)
            reels = [list(range(n)), list(range(n, len(woorde)))]
    f = _font(g)
    hoof = -f.getbbox("H", anchor="ls")[1]
    lyn = int(g * 1.04)
    basis0 = (BAAN_H - (hoof + lyn * (len(reels) - 1))) / 2 + hoof
    dx = max(4, int(g * 0.06))
    bs = [d.textlength(w, font=f) for w in woorde]
    for r, idxs in enumerate(reels):
        y = basis0 + r * lyn
        x = (W - (sum(bs[i] for i in idxs) + gap * (len(idxs) - 1))) / 2
        for i in idxs:
            teks = woorde[i]
            if blok[i]["i"] == aktief:
                for skuif, kleur in ((dx, MAG), (-dx, CYA)):
                    laag = Image.new("RGBA", im.size, (0, 0, 0, 0))
                    ImageDraw.Draw(laag).text((x + skuif, y), teks, font=f, fill=kleur + (240,), anchor="ls")
                    im.alpha_composite(laag)
                d.text((x, y), teks, font=f, fill=WIT, anchor="ls")
            else:
                d.text((x, y), teks, font=f, fill=DOF, anchor="ls")
            x += bs[i] + gap
    im.save(pad)


def _plaatjie(im, x, y, breed, hoog, radius=12):
    ImageDraw.Draw(im).rounded_rectangle([x, y, x + breed, y + hoog], radius=radius, fill=GROND + (255,))


def _naam(im, teks, x, y=None, onderkant=None):
    """'n Naamkaartjie op 'n donker plaatjie — die video agter wissel van lig tot donker."""
    d = ImageDraw.Draw(im)
    f = _font(36)
    tw = d.textlength(teks, font=f)
    hoof = -f.getbbox("H", anchor="ls")[1]
    pw, ph = 22, 16
    bw, bh = int(tw + pw * 2), hoof + ph * 2
    if y is None:
        y = onderkant - bh
    _plaatjie(im, x, y, bw, bh)
    d.text((x + pw, y + ph + hoof), teks, font=f, fill=WIT, anchor="ls")


def oorleg(pad, bo_naam, onder_naam):
    """Alles wat nie beweeg nie: die baan, die naamkaartjies en die woordmerk."""
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(im).rectangle([0, BAAN_Y, W, ONDER_Y - 1], fill=GROND + (255,))
    # Die kaartjies flank die baan — bo-spreker s'n net daarbo, onder s'n net daaronder.
    _naam(im, bo_naam, 40, onderkant=BAAN_Y - 22)
    _naam(im, onder_naam, 40, y=ONDER_Y + 22)
    # Die woordmerk se wit letters verdwyn teen 'n ligte muur; dit kry sy eie plaatjie.
    # Bo-regs: onder TikTok/Reels se kopbalk (~180px) en bo hul knoppie-kolom.
    wm = Image.open(WOORDMERK).convert("RGBA")
    ww = 210
    wm = wm.resize((ww, round(wm.height * ww / wm.width)), Image.LANCZOS)
    p = 16
    x, y = W - 40 - ww - p * 2, 196
    _plaatjie(im, x, y, ww + p * 2, wm.height + p * 2, radius=16)
    im.alpha_composite(wm, (x + p, y + p))
    im.save(pad)


def _sonder_stopwoorde(s):
    teks = " ".join(w for w in s["teks"].split() if not STOPWOORD.match(w))
    return {**s, "teks": teks}


def maak(kort, segs, kfg, gids):
    t0, t1 = kort["begin"], kort["einde"]
    duur = t1 - t0
    naam = kort["naam"]
    werk = f"{gids}/{naam}-werk"
    os.makedirs(werk, exist_ok=True)

    knip = [_sonder_stopwoorde(s) for s in segs if s["einde"] > t0 and s["begin"] < t1]
    blokke = woordtye([s for s in knip if s["teks"]], kfg["klank"])

    rame = []
    for woorde in blokke:
        for blok in blokke_van(woorde):
            for w in blok:
                p = f"{werk}/k{len(rame):04d}.png"
                teken(blok, w["i"], p)
                a = max(0.0, w["begin"] - t0 - VOORSPRONG)
                e = max(a + 0.05, min(duur, w["einde"] - t0 - VOORSPRONG))
                rame.append((p, a, e))

    # Tussen twee segmente is daar dikwels 0,1-0,3s stilte. In eiaai.py se leë
    # raam val dit weg; hier sit die teks op 'n strook, en 'n strook wat vir drie
    # rame leeg flits lees soos 'n hapering. Hou die vorige blok oor so 'n gaping.
    BRUG = 0.35
    for k in range(len(rame) - 1):
        p, a, e = rame[k]
        volgende = rame[k + 1][1]
        if 0 < volgende - e < BRUG:
            rame[k] = (p, a, volgende)

    Image.new("RGBA", (W, BAAN_H), (0, 0, 0, 0)).save(f"{werk}/leeg.png")
    lys = f"{werk}/baan.txt"
    with open(lys, "w") as f:
        vorige = 0.0
        for p, a, e in rame:
            if a > vorige + 0.01:
                f.write(f"file '{os.path.abspath(werk)}/leeg.png'\nduration {a - vorige:.3f}\n")
            f.write(f"file '{os.path.abspath(p)}'\nduration {max(0.05, e - a):.3f}\n")
            vorige = e
        if duur > vorige:
            f.write(f"file '{os.path.abspath(werk)}/leeg.png'\nduration {duur - vorige:.3f}\n")
        f.write(f"file '{os.path.abspath(rame[-1][0])}'\n")
    baan = f"{werk}/baan.mov"
    subprocess.run(["ffmpeg", "-v", "error", "-f", "concat", "-safe", "0", "-i", lys,
                    "-c:v", "qtrle", "-pix_fmt", "argb", "-r", "30", baan, "-y"], check=True)

    ol = f"{werk}/oorleg.png"
    oorleg(ol, kfg["bo"]["naam"], kfg["onder"]["naam"])

    bx, by, bw, bh = kfg["bo"]["snit"]
    ox, oy, ow, oh = kfg["onder"]["snit"]
    # Die bron is 720p; 'n paneel word ~1,7x opgeskaal. Lanczos plus 'n ligte
    # unsharp hou die gesig skerp sonder die kraakrand van 'n harder masker.
    skerp = "unsharp=5:5:0.5"
    kern = f"{werk}/kern.mp4"
    subprocess.run([
        "ffmpeg", "-v", "error",
        "-ss", f"{t0:.3f}", "-t", f"{duur:.3f}", "-i", kfg["bron"],
        "-loop", "1", "-t", f"{duur:.3f}", "-i", ol,
        "-i", baan,
        "-filter_complex",
        f"[0:v]split=2[a][b];"
        f"[a]crop={bw}:{bh}:{bx}:{by},scale={W}:{VAK_H}:flags=lanczos,{skerp}[bo];"
        f"[b]crop={ow}:{oh}:{ox}:{oy},scale={W}:{VAK_H}:flags=lanczos,{skerp}[on];"
        f"[bo]pad={W}:{H}:0:0:color=0x393939[p];"
        f"[p][on]overlay=0:{ONDER_Y}[v0];"
        f"[v0][1:v]overlay=0:0[v1];"
        f"[v1][2:v]overlay=0:{BAAN_Y}:shortest=0:eof_action=pass,fps=30,format=yuv420p[v];"
        # 'n Knip middel-in spraak klik sonder 'n vervaag; 60ms is onhoorbaar as 'n vervaag.
        f"[0:a]afade=t=in:d=0.06,afade=t=out:st={max(0, duur - 0.25):.3f}:d=0.25[a]",
        "-map", "[v]", "-map", "[a]",
        "-c:v", "libx264", "-preset", "slow", "-crf", "23",
        "-c:a", "aac", "-b:a", "160k", "-t", f"{duur:.3f}", "-movflags", "+faststart", kern, "-y"], check=True)

    tempo = subprocess.run(
        ["ffprobe", "-v", "error", "-select_streams", "a:0", "-show_entries",
         "stream=sample_rate", "-of", "default=nw=1:nk=1", kern],
        capture_output=True, text=True, check=True).stdout.strip() or "44100"
    uitro_png = f"{werk}/uitro.jpg"
    uitro_kaart(uitro_png)
    uitro_mp4 = f"{werk}/uitro.mp4"
    subprocess.run([
        "ffmpeg", "-v", "error", "-loop", "1", "-t", str(UITRO_S), "-i", uitro_png,
        "-f", "lavfi", "-t", str(UITRO_S), "-i", f"anullsrc=r={tempo}:cl=stereo",
        "-c:v", "libx264", "-preset", "slow", "-crf", "23", "-pix_fmt", "yuv420p",
        "-r", "30", "-c:a", "aac", "-b:a", "160k", "-shortest", uitro_mp4, "-y"], check=True)

    saam = f"{werk}/saam.txt"
    with open(saam, "w") as f:
        f.write(f"file '{os.path.abspath(kern)}'\nfile '{os.path.abspath(uitro_mp4)}'\n")
    uit = f"{gids}/{naam}.mp4"
    subprocess.run(["ffmpeg", "-v", "error", "-f", "concat", "-safe", "0", "-i", saam,
                    "-c", "copy", "-movflags", "+faststart", uit, "-y"], check=True)
    return uit, len(rame)


if __name__ == "__main__":
    kfg = json.load(open("gestapel.json"))
    for kant in ("bo", "onder"):
        _, _, w, h = kfg[kant]["snit"]
        assert abs(w / h - W / VAK_H) < 0.01, f"{kant}-snit {w}x{h} is nie {W}:{VAK_H} nie"
    segs = json.load(open(kfg["transkripsie"]))
    watter = [int(x) for x in sys.argv[1:]]
    os.makedirs("shorts", exist_ok=True)
    for i, k in enumerate(kfg["shorts"]):
        if watter and i not in watter:
            continue
        uit, n = maak(k, segs, kfg, "shorts")
        mb = os.path.getsize(uit) / 1e6
        print(f"{i:2d} {k['naam'][:40]:40s} {n:3d} woordrame  {k['einde'] - k['begin']:5.1f}s  {mb:.1f}MB  {uit}")
