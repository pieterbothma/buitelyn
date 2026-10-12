#!/usr/bin/env python3
"""Ei-Aai-short: 9:16 vir 'n KLANK-episode, met karaoke-onderskrifte en 'n uitro.

Die suster van karaoke.py. Die verskil is nie handelsmerk nie, dis die BRON:
Buitelyn is 'n video van AP wat praat, en karaoke.py sny 'n 9:16-venster om sy
gesig. Ei-Aai is 'n podcast — die YouTube-"video" is 'n stilstaande omslag in
swart balke. Daar is niks om te sny nie, so die raam word GEBOU:

    woordmerk  ->  kop-blokkie  ->  karaoke  ->  golfvorm

Alles bo stroom-af van die transkripsie is gedeel en onaangeraak: transkribeer.mjs
lees audio.mp3 en kies-shorts.mjs lees net die transkripsie. Nie een weet of daar
'n beeld is nie.

VEILIGE SONE. TikTok/Reels/Shorts bedek die onderste ~400px (byskrif, gebruiker,
musiek), regs ~150px (knoppies) en bo ~180px. Die hele uitleg sit dus in y
180-1520 en die onderste band bly LEEG — dit is bedoel, nie onafgewerk nie.
"""
import json, os, subprocess, sys
from array import array
from PIL import Image, ImageDraw, ImageFont

W, H = 1080, 1920
PUBLIC = "/Users/pieterbothma/die buitelyn/videos/buitelyn-episode/public"
FONT_B = f"{PUBLIC}/fonts/LeagueSpartan-700.ttf"
FONT_M = f"{PUBLIC}/fonts/LeagueSpartan-500.ttf"

GROND = (0x39, 0x39, 0x39)
TERRA = (0xC2, 0x4E, 0x4A)
MAG   = (0xFB, 0x00, 0xFC)
CYA   = (0x00, 0xFD, 0xFD)
WIT   = (255, 255, 255)
DOF   = (208, 208, 208)          # nog-nie-gesproke woorde
TERRA_DOF = (0x6A, 0x3A, 0x38)   # nog-nie-gespeelde golf

WOORDMERK = f"{PUBLIC}/eiaai-woordmerk.png"

# Uitleg — die getalle kom reguit uit die goedgekeurde uitlegproef.
WM_Y, WM_W       = 230, 700
KOP_Y            = 700
KOP_MAKS         = 62            # pas afwaarts as die episodenaam lank is
BYSKRIF_Y        = 1050
GROOTTE_MAKS     = 118
BAAN_H           = 240           # onderskrif-baan; eindig by 1290, net bo die golf (1295)
TWEE_REELS_ONDER = 72            # krimp een reël verder as dit, breek eerder in twee
TWEE_REELS_MAKS  = 100
KOLOM            = 940           # breedste teks-kolom binne die veilige sone
WF_X, WF_TOP     = 150, 1295
WF_W, WF_H       = 780, 190
WF_BALKE         = 52

PER_BLOK   = 3
VOORSPRONG = 0.08
KLANK      = "audio.mp3"     # dieselfde klank as die transkripsie
BRON_KLANK = "bron.m4a"      # volle gehalte, vir die short self
UITRO_S    = 3.6

from woordtye import woordtye as _woordtye_gemeet
from karaoke import _ikoon_youtube, _ikoon_tiktok, _ikoon_instagram, blokke_van


def _font(g):
    return ImageFont.truetype(FONT_B, g)


def _pas(d, woorde, maks_b, begin):
    """Grootste puntgrootte waar die reël nog binne maks_b pas."""
    g = begin
    while g > 44:
        f = _font(g); gap = int(g * 0.22)
        b = sum(d.textlength(w, font=f) for w in woorde) + gap * (len(woorde) - 1)
        if b <= maks_b:
            return g, gap
        g -= 2
    return g, int(g * 0.22)


def teken(blok, aktief, pad):
    """Een karaoke-toestand: die woorde LANGS mekaar op een reël.

    Buitelyn stapel drie woorde onder mekaar oor AP se video; hier is die raam
    leeg, so een reël lees rustiger en laat die golfvorm sy eie plek behou.

    Die aktiewe woord kry die woordmerk se kanaalsplitsing — magenta een kant,
    siaan die ander — eerder as 'n blok. Die glitch IS die handelsmerk; 'n blok
    sou 'n Buitelyn-gebaar in Ei-Aai-kleure wees.
    """
    im = Image.new("RGBA", (W, BAAN_H), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    woorde = [w["w"].upper() for w in blok]
    g, gap = _pas(d, woorde, KOLOM, GROOTTE_MAKS)
    reels = [list(range(len(woorde)))]
    # Afrikaanse samestellings is lank. "KONSERWATIEWE MIDDEL-AMERIKA GEDURENDE"
    # het op een reël tot 44pt gekrimp — 'n derde van die gewone grootte en op 'n
    # foon onleesbaar. Onder die drempel wen twee reëls op 'n groter grootte.
    if g < TWEE_REELS_ONDER and len(woorde) > 1:
        beste = None
        # By gelyke grootte wen die mees gebalanseerde breuk — anders staan
        # "DIE" alleen bo "INTERESSANTE DING", en dit lees soos 'n fout.
        f_toets = _font(TWEE_REELS_MAKS)
        for n in range(1, len(woorde)):
            g2 = min(_pas(d, woorde[:n], KOLOM, TWEE_REELS_MAKS)[0],
                     _pas(d, woorde[n:], KOLOM, TWEE_REELS_MAKS)[0])
            wb = abs(d.textlength(" ".join(woorde[:n]), font=f_toets)
                     - d.textlength(" ".join(woorde[n:]), font=f_toets))
            if beste is None or (g2, -wb) > (beste[0], -beste[2]):
                beste = (g2, n, wb)
        if beste[0] > g:
            g, n = beste[0], beste[1]
            gap = int(g * 0.22)
            reels = [list(range(n)), list(range(n, len(woorde)))]
    f = _font(g)
    dx = max(4, int(g * 0.06))
    bs = [d.textlength(w, font=f) for w in woorde]
    for r, idxs in enumerate(reels):
        y = 20 if len(reels) == 1 else 4 + r * int(g * 1.04)
        x = (W - (sum(bs[i] for i in idxs) + gap * (len(idxs) - 1))) / 2
        for i in idxs:
            teks = woorde[i]
            if blok[i]["i"] == aktief:
                for skuif, kleur in ((dx, MAG), (-dx, CYA)):
                    laag = Image.new("RGBA", im.size, (0, 0, 0, 0))
                    ImageDraw.Draw(laag).text((x + skuif, y), teks, font=f, fill=kleur + (240,))
                    im.alpha_composite(laag)
                d.text((x, y), teks, font=f, fill=WIT)
            else:
                d.text((x, y), teks, font=f, fill=DOF)
            x += bs[i] + gap
    im.save(pad)
    return im.height


def _vlakke(bron, t0, duur, n=WF_BALKE):
    """RMS per balk, reguit uit die klank van HIERDIE knip.

    8kHz mono is ruim genoeg vir 'n vlakmeter en hou die deko'ering klein.
    """
    rou = subprocess.run(
        ["ffmpeg", "-v", "error", "-ss", str(t0), "-t", str(duur), "-i", bron,
         "-ac", "1", "-ar", "8000", "-f", "s16le", "-"],
        capture_output=True, check=True).stdout
    s = array("h"); s.frombytes(rou[: len(rou) // 2 * 2])
    if not len(s):
        return [0.15] * n
    per = max(1, len(s) // n)
    uit = []
    for i in range(n):
        stuk = s[i * per:(i + 1) * per] or s[-per:]
        uit.append((sum(v * v for v in stuk) / len(stuk)) ** 0.5 / 32768)
    hoog = max(uit) or 1.0
    # Wortel-skaal: spraak se pieke is skaars, en 'n lineêre meter lyk dood.
    return [min(1.0, (v / hoog) ** 0.5) for v in uit]


def _golf_png(pad, vlakke, kleur):
    im = Image.new("RGBA", (WF_W, WF_H), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    sp = WF_W // len(vlakke)
    for i, v in enumerate(vlakke):
        a = max(6, int(WF_H * v))
        x = i * sp
        d.rounded_rectangle([x, WF_H // 2 - a // 2, x + sp - 5, WF_H // 2 + a // 2],
                            radius=4, fill=kleur)
    im.save(pad)


def _kop(d, im, teks):
    """Die episodenaam in 'n dun blokkie — 'n eggo van die omslag se 'WERK.'."""
    teks = teks.upper()
    pw, ph = 46, 30
    g = KOP_MAKS
    while g > 28:
        f = _font(g)
        if d.textlength(teks, font=f) + pw * 2 <= KOLOM + 20:
            break
        g -= 2
    f = _font(g)
    bb = d.textbbox((0, 0), teks, font=f)
    tw, th = bb[2] - bb[0], bb[3] - bb[1]
    bw, bh = tw + pw * 2, th + ph * 2
    x = (W - bw) // 2
    d.rounded_rectangle([x, KOP_Y, x + bw, KOP_Y + bh], radius=16, outline=(235, 235, 235), width=4)
    d.text((W // 2, KOP_Y + bh // 2 + 2), teks, font=f, fill=WIT, anchor="mm")


def agtergrond(pad, episode, vlakke):
    im = Image.new("RGB", (W, H), GROND)
    d = ImageDraw.Draw(im)
    wm = Image.open(WOORDMERK).convert("RGBA")
    h = round(wm.height * WM_W / wm.width)
    wm = wm.resize((WM_W, h), Image.LANCZOS)
    im.paste(wm, ((W - WM_W) // 2, WM_Y), wm)
    _kop(d, im, episode)
    # Die dowwe golf sit in die agtergrond; die helder een word oorgelê en
    # tydgewys oopgemaak, sodat die golf homself inteken soos die knip speel.
    dof = Image.new("RGBA", (WF_W, WF_H), (0, 0, 0, 0))
    dd = ImageDraw.Draw(dof)
    sp = WF_W // len(vlakke)
    for i, v in enumerate(vlakke):
        a = max(6, int(WF_H * v))
        dd.rounded_rectangle([i * sp, WF_H // 2 - a // 2, i * sp + sp - 5, WF_H // 2 + a // 2],
                             radius=4, fill=TERRA_DOF)
    im.paste(dof, (WF_X, WF_TOP), dof)
    im.save(pad)


def uitro_kaart(pad):
    im = Image.new("RGB", (W, H), GROND)
    d = ImageDraw.Draw(im)
    wm = Image.open(WOORDMERK).convert("RGBA")
    mw = 720
    wm = wm.resize((mw, round(wm.height * mw / wm.width)), Image.LANCZOS)
    y = 560
    im.paste(wm, ((W - mw) // 2, y), wm)
    ry = y + wm.height + 150
    f_kop = _font(62)
    d.text((W // 2, ry), "VOLLE EPISODE OP", font=f_kop, fill=WIT, anchor="ma")
    f_yt = _font(62)
    teks = "YOUTUBE"
    tw = d.textlength(teks, font=f_yt)
    bx, by = (W - tw) / 2, ry + 96
    d.rectangle([bx - 26, by - 12, bx + tw + 26, by + 78], fill=TERRA)
    d.text((bx, by), teks, font=f_yt, fill=WIT)
    # ikone + handvatsel
    g = 66; gaping = 34
    x = (W - (g * 3 + gaping * 2)) / 2
    iy = by + 150
    for fn in (_ikoon_youtube, _ikoon_tiktok, _ikoon_instagram):
        fn(d, x, iy, g, WIT); x += g + gaping
    # Ei-Aai het nie sy eie kanaal nie — die episodes woon op Buitelyn s'''n, so
    # die uitro moet die kyker DAARHEEN stuur. Die handelsmerk in die raam is
    # Ei-Aai; die adres is @buitelyn.
    d.text((W // 2, iy + g + 34), "@buitelyn", font=_font(64), fill=WIT, anchor="ma")
    im.save(pad, quality=95)


def maak(idx, kort, segs, episode, gids):
    t0, t1 = kort["begin"], kort["einde"]
    import re as _re
    veilig = _re.sub(r"[^0-9A-Za-z, -]", "", kort["onderwerp"]).strip()
    naam = f"{idx:02d}-{veilig}"
    werk = f"{gids}/{naam}-werk"
    os.makedirs(werk, exist_ok=True)

    # MAAK KLAAR WAT JY BEGIN. Die model kies 'n einde op 'n reël se tyd, maar
    # daardie reël loop dikwels nog 'n paar sekondes verder — sny jy daar, stop
    # die short middel-in 'n sin en dit voel stukkend.
    #
    # karaoke.py doen dit reeds, maar per ongeluk: sy onderskrif-baan loop verby
    # die knip en overlay se shortest=0 rek die uitvoer saam. Hier staan dit
    # eksplisiet, met 'n plafon sodat een lang slotsegment nie die short oprek nie.
    # NAAT is nie nul nie: die model kies 'n einde op 'n reël se BEGIN-tyd, so 'n
    # segment wat presies daar begin val met 'n streng < buite die venster. Op
    # hierdie episode het dit "Of nie." afgesny — die twee woorde wat die hele
    # stelling laat land.
    MAKS_REK, NAAT, STERT_MAKS = 6.0, 0.25, 2.0
    knip = [s for s in segs if s["einde"] > t0 and s["begin"] < t1]
    if knip:
        t1 = min(max(t1, knip[-1]["einde"]), t1 + MAKS_REK)
    # 'n KORT segment wat presies by die naat begin is 'n stert — "Of nie." laat
    # die hele stelling land. 'n LANG een is die volgende gedagte, en om dit in
    # te sleep is nie sin-voltooiing nie, dis 5s opvulsel wat die model nooit
    # gekies het nie. Die lengte is die enigste betroubare onderskeid.
    stert = [s for s in segs
             if t1 <= s["begin"] <= t1 + NAAT and s["einde"] - s["begin"] <= STERT_MAKS]
    if stert:
        t1 = stert[0]["einde"]
    knip = [s for s in segs if s["einde"] > t0 and s["begin"] < t1]
    duur = t1 - t0

    vlakke = _vlakke(BRON_KLANK, t0, duur)
    agt = f"{werk}/agtergrond.png"
    agtergrond(agt, episode, vlakke)
    helder = f"{werk}/golf-helder.png"
    _golf_png(helder, vlakke, TERRA)

    blokke = _woordtye_gemeet(knip, KLANK)

    rame = []
    for woorde in blokke:
        for blok in blokke_van(woorde):
            for w in blok:
                p = f"{werk}/k{len(rame):04d}.png"
                teken(blok, w["i"], p)
                a = max(0.0, w["begin"] - t0 - VOORSPRONG)
                e = max(a + 0.05, min(duur, w["einde"] - t0 - VOORSPRONG))
                rame.append((p, a, e))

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

    # Die helder golf word met geq oopgemaak: alles links van die speelkop bly,
    # alles regs word deursigtig. Een filter, geen raam-per-raam PNG's.
    kern = f"{werk}/kern.mp4"
    subprocess.run([
        "ffmpeg", "-v", "error",
        "-loop", "1", "-t", f"{duur:.3f}", "-i", agt,
        # OOK gelus: geq se T loop net as die invoer 'n stroom is. As 'n enkele
        # stilprent bly dit vir ewig op T=0, en die masker versteek dan alles.
        "-loop", "1", "-t", f"{duur:.3f}", "-i", helder,
        "-i", baan,
        "-ss", str(t0), "-t", f"{duur:.3f}", "-i", BRON_KLANK,
        "-filter_complex",
        f"[1:v]format=rgba,geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':"
        f"a='if(lt(X,{WF_W}*T/{duur:.3f}),alpha(X,Y),0)'[wf];"
        f"[0:v][wf]overlay={WF_X}:{WF_TOP}[v1];"
        f"[v1][2:v]overlay=0:{BYSKRIF_Y}:shortest=0[v]",
        "-map", "[v]", "-map", "3:a",
        "-c:v", "libx264", "-preset", "slow", "-crf", "23", "-pix_fmt", "yuv420p",
        "-r", "30", "-c:a", "aac", "-b:a", "160k", "-t", f"{duur:.3f}", kern, "-y"], check=True)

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
    episode = os.environ.get("EPISODE", "Gaan AI my werk vat?")
    watter = [int(x) for x in sys.argv[1:]]
    segs = json.load(open("transkripsie-sekondes.json"))
    shorts = json.load(open("shorts.json"))
    os.makedirs("shorts", exist_ok=True)
    for i, k in enumerate(shorts):
        if watter and i not in watter:
            continue
        uit, n = maak(i, k, segs, episode, "shorts")
        mb = os.path.getsize(uit) / 1e6
        print(f"{i:2d} {k['titel'][:34]:34s} {n:3d} woordrame  {mb:.1f}MB  {uit}")
