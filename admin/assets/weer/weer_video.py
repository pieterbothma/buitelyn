"""Promenader weather reel: photos + masthead + animated weather card + music -> 1080x1920 MP4.

Usage: python3 weer_video.py spec.json uit.mp4 [ffmpeg-binary]

spec.json:
{
  "datum_teks": "Monday 30 November",
  "huidig": 18, "toestand": "Sunny", "hoog": "High 23°", "laag": "Low 15°", "vanaand": "Clear tonight",
  "ikoon": "son",                  # son | son-wolk | wolk | reen | storm | wind | mis
  "ink": "swart",                  # swart | wit
  "musiek": "musiek-sonnig.mp3",
  "fotos": [{"pad": "foto0.jpg", "fx": 0.25, "fy": 0.5}, ...]   # 1-3, fx/fy = focus 0..1
}

Runs both locally (macOS) and in the Vercel Sandbox (python3.13 + static ffmpeg).
Approved look: Piet, 30 Nov 2026 (seepunt-weer-2026-11-30-promenader-musiek.mp4).
"""
import json, math, os, shutil, subprocess, sys, tempfile
from PIL import Image, ImageDraw, ImageFont, ImageOps

HIER = os.path.dirname(os.path.abspath(__file__))
FPS, DUR, SW, SH = 30, 12.4, 1080, 1920
XF = 0.8                     # crossfade between photos
X0 = 120                     # shared left edge with the masthead
LW = 840                     # masthead width; the rule spans the same

cl = lambda x: max(0.0, min(1.0, x))
oc = lambda x: 1 - (1 - x) ** 3
ic = lambda x: x ** 3
def prog(t, a, b): return cl((t - a) / (b - a))


def font(naam, size):
    return ImageFont.truetype(os.path.join(HIER, naam), size)


# ---------- photos ----------
def voorberei_foto(bron, uit, fx, fy):
    """Cover-crop to 9:16 around the focus point, 2160x3840."""
    im = ImageOps.exif_transpose(Image.open(bron)).convert("RGB")
    tw, th = 2160, 3840
    s = max(tw / im.width, th / im.height)
    im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
    x = round(min(max(fx * im.width - tw / 2, 0), im.width - tw))
    y = round(min(max(fy * im.height - th / 2, 0), im.height - th))
    im.crop((x, y, x + tw, y + th)).save(uit, quality=94)
    # focus point inside the cropped frame, for the push-in
    return cl((fx * im.width - x) / tw), cl((fy * im.height - y) / th)


# ---------- weather icons (drawn, no emoji) ----------
SS = 4
def _canvas(n): return Image.new("RGBA", (n * SS, n * SS), (0, 0, 0, 0))

def _sun(d, cx, cy, r, ray0, ray1, angle, ink, w):
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=ink)
    for k in range(12):
        a = math.radians(angle + k * 30)
        d.line([cx + ray0 * math.cos(a), cy + ray0 * math.sin(a),
                cx + ray1 * math.cos(a), cy + ray1 * math.sin(a)], fill=ink, width=w)

def _cloud(d, cx, cy, s, ink):
    # three overlapping lobes on a flat base
    d.ellipse([cx - 1.0 * s, cy - 0.35 * s, cx - 0.2 * s, cy + 0.45 * s], fill=ink)
    d.ellipse([cx - 0.55 * s, cy - 0.75 * s, cx + 0.45 * s, cy + 0.25 * s], fill=ink)
    d.ellipse([cx + 0.05 * s, cy - 0.45 * s, cx + 0.95 * s, cy + 0.45 * s], fill=ink)
    d.rectangle([cx - 0.6 * s, cy, cx + 0.55 * s, cy + 0.45 * s], fill=ink)

def ikoon(soort, t, ink):
    """Returns RGBA ~152px icon; t drives the slow motion."""
    N = 152; im = _canvas(N); d = ImageDraw.Draw(im); c = N * SS / 2; u = SS
    if soort == "son":
        _sun(d, c, c, 34 * u, 50 * u, 70 * u, t * 12, ink, 6 * u)
    elif soort == "son-wolk":
        _sun(d, c + 22 * u, c - 22 * u, 24 * u, 36 * u, 50 * u, t * 12, ink, 5 * u)
        hole = Image.new("L", im.size, 0); hd = ImageDraw.Draw(hole)
        _cloud(hd, c - 8 * u, c + 22 * u, 62 * u, 255)
        hole = hole.filter(__import__("PIL.ImageFilter", fromlist=["MaxFilter"]).MaxFilter(4 * u + 1))
        im.putalpha(Image.composite(Image.new("L", im.size, 0), im.getchannel("A"), hole))
        d = ImageDraw.Draw(im)
        _cloud(d, c - 8 * u, c + 22 * u, 58 * u, ink)
    elif soort in ("wolk", "reen", "storm"):
        dx = 4 * u * math.sin(t * 0.8)
        _cloud(d, c + dx, c - (10 * u if soort != "wolk" else 0), 64 * u, ink)
        if soort == "reen":
            for k, x in enumerate((-34, -6, 22)):
                off = ((t * 40 + k * 9) % 18) * u
                d.line([c + x * u, c + 38 * u + off, c + (x - 8) * u, c + 58 * u + off], fill=ink, width=6 * u)
        if soort == "storm":
            d.polygon([(c + 2 * u, c + 26 * u), (c - 16 * u, c + 58 * u), (c - 2 * u, c + 58 * u),
                       (c - 12 * u, c + 84 * u), (c + 18 * u, c + 46 * u), (c + 4 * u, c + 46 * u),
                       (c + 14 * u, c + 26 * u)], fill=ink)
    elif soort == "wind":
        for k, (y, L) in enumerate(((-30, 96), (0, 120), (30, 80))):
            ph = 6 * u * math.sin(t * 1.6 + k)
            x0 = c - 60 * u + ph; x1 = x0 + L * u
            d.line([x0, c + y * u, x1, c + y * u], fill=ink, width=7 * u)
            d.arc([x1 - 14 * u, c + (y - 28) * u, x1 + 14 * u, c + y * u], -90, 90, fill=ink, width=7 * u)
    else:  # mis
        for k, y in enumerate((-36, -12, 12, 36)):
            ph = 8 * u * math.sin(t * 0.9 + k * 1.3)
            d.line([c - 62 * u + ph, c + y * u, c + 62 * u + ph, c + y * u], fill=ink, width=7 * u)
    return im.resize((N, N), Image.LANCZOS)


# ---------- overlay frames ----------
def teken_raampies(spec, gids):
    INK = (12, 12, 12) if spec.get("ink", "swart") == "swart" else (250, 250, 248)
    INKA = INK + (255,)
    f_big = font("MuseoModerno-700.ttf", 300)
    f_date = font("Merriweather-Italic-400.ttf", 40)
    f_line = font("Merriweather-400.ttf", 44)
    f_lbl = font("Merriweather-700.ttf", 44)

    def text_layer(s, f):
        l, t, r, b = f.getbbox(s)
        im = Image.new("RGBA", (max(1, r + 4), max(1, b + 4)), (0, 0, 0, 0))
        ImageDraw.Draw(im).text((0, 0), s, font=f, fill=INKA)
        return im

    def fade(im, a):
        if a >= 1: return im
        im = im.copy(); im.putalpha(im.getchannel("A").point(lambda v: round(v * a))); return im

    logo = Image.open(os.path.join(HIER, "logo.png")).convert("RGBA")
    logo = logo.resize((LW, round(logo.height * LW / logo.width)), Image.LANCZOS)
    if spec.get("ink") == "wit":
        wit = Image.new("RGBA", logo.size, INK + (0,)); wit.putalpha(logo.getchannel("A")); logo = wit
    LH = logo.height; LOGO_Y = 230; FEATHER = 140

    def wipe(edge, reveal):
        m = Image.new("L", (LW, 1))
        m.putdata([round(255 * (v if reveal else 1 - v)) for v in (cl((edge - x) / FEATHER + 0.5) for x in range(LW))])
        return m.resize((LW, LH))

    RULE_Y = LOGO_Y + LH + 34
    DATE_Y = RULE_Y + 26
    BIG_Y = DATE_Y + 50
    COL_X = 600
    date_im = text_layer(spec["datum_teks"], f_date)
    rows = [(spec["toestand"], f_lbl), (spec["hoog"], f_line), (spec["laag"], f_line), (spec["vanaand"], f_line)]
    rows = [(s, f) for s, f in rows if s]
    # Right column: 40px right margin. The first row (condition) also leaves
    # room for the icon beside it: icon centre sits 90px past the label and
    # the icon (~140px wide) must end inside the margin.
    ICON_GAP, ICON_HALF = 90, 70
    COL_MAX = SW - 40 - COL_X
    COL_MAX_FIRST = SW - 40 - ICON_HALF - ICON_GAP - COL_X

    def fit_layer(s, f, maks):
        # long labels shrink to fit rather than clip
        size = f.size
        while size > 28 and f.font_variant(size=size).getlength(s) > maks:
            size -= 2
        return text_layer(s, f.font_variant(size=size))
    row_ims = [fit_layer(s, f, COL_MAX_FIRST if k == 0 else COL_MAX) for k, (s, f) in enumerate(rows)]
    ROW_Y0 = BIG_Y + 70; ROW_GAP = 66
    ICON_C = (COL_X + (row_ims[0].width if row_ims else 160) + ICON_GAP, ROW_Y0 + 24)

    LOGO_IN = (0.30, 1.20); LOGO_OUT = (11.10, 11.80)
    RULE_IN = (0.90, 1.70); RULE_OUT = (10.85, 11.45)
    DATE_IN = (1.10, 1.70); BIG_IN = (1.30, 2.10); COUNT = (1.30, 2.40); ICON_IN = (1.90, 2.50)
    ROWS_IN = [(2.00 + 0.18 * k, 2.60 + 0.18 * k) for k in range(len(rows))]
    OUT0 = 10.30
    doel = int(round(float(spec["huidig"])))

    def enter(t, w, rise=22):
        p = oc(prog(t, *w)); return p, round(rise * (1 - p))

    def leave(t, k, rise=14):
        a = OUT0 + 0.08 * k; p = ic(prog(t, a, a + 0.5)); return 1 - p, round(-rise * p)

    empty_ok = None
    for i in range(round(FPS * DUR)):
        t = i / FPS
        fr = Image.new("RGBA", (SW, SH), (0, 0, 0, 0)); d = ImageDraw.Draw(fr)
        if LOGO_IN[0] <= t <= LOGO_OUT[1]:
            layer = logo.copy(); dy = 0; m = None
            if t <= LOGO_IN[1]:
                p = oc(prog(t, *LOGO_IN)); m = wipe(-FEATHER + p * (LW + 2 * FEATHER), True); dy = round(28 * (1 - p))
            elif t >= LOGO_OUT[0]:
                p = ic(prog(t, *LOGO_OUT)); m = wipe(-FEATHER + p * (LW + 2 * FEATHER), False); dy = round(-20 * p)
            if m is not None:
                layer.putalpha(Image.composite(layer.getchannel("A"), Image.new("L", (LW, LH), 0), m))
            fr.alpha_composite(layer, (X0, LOGO_Y + dy))
        a, b = X0, X0 + LW
        if RULE_IN[0] <= t <= RULE_OUT[1]:
            if t <= RULE_IN[1]: b = a + round(LW * oc(prog(t, *RULE_IN)))
            elif t >= RULE_OUT[0]: a = a + round(LW * ic(prog(t, *RULE_OUT)))
            if b > a: d.rectangle([a, RULE_Y, b, RULE_Y + 2], fill=INKA)

        def place(im, x, y, w, k, rise=22):
            p, dy = enter(t, w, rise)
            if p <= 0: return
            q, dy2 = leave(t, k)
            if p * q > 0: fr.alpha_composite(fade(im, p * q), (x, y + dy + dy2))

        place(date_im, X0, DATE_Y, DATE_IN, 0)
        n = round(doel * oc(prog(t, *COUNT)))
        place(text_layer(f"{n}°", f_big), X0 - 12, BIG_Y - 40, BIG_IN, 1, rise=40)
        p, _ = enter(t, ICON_IN)
        if p > 0:
            s = ikoon(spec.get("ikoon", "son"), t, INKA)
            sc = 0.6 + 0.4 * p
            s = s.resize((max(1, round(s.width * sc)), max(1, round(s.height * sc))), Image.LANCZOS)
            q, dy2 = leave(t, 2)
            if p * q > 0:
                fr.alpha_composite(fade(s, p * q), (ICON_C[0] - s.width // 2, ICON_C[1] - s.height // 2 + dy2))
        for k, im in enumerate(row_ims):
            place(im, COL_X, ROW_Y0 + k * ROW_GAP, ROWS_IN[k], 2 + k)
        fr.save(os.path.join(gids, f"{i:04d}.png"), compress_level=1)


# ---------- assemble ----------
def main():
    spec_pad, uit = sys.argv[1], sys.argv[2]
    ff = sys.argv[3] if len(sys.argv) > 3 else (shutil.which("ffmpeg") or "ffmpeg")
    spec = json.load(open(spec_pad))
    basis = os.path.dirname(os.path.abspath(spec_pad))
    fotos = spec["fotos"][:3]
    if not fotos: sys.exit("geen fotos nie")
    werk = tempfile.mkdtemp(prefix="weer-")
    raam = os.path.join(werk, "raam"); os.makedirs(raam)

    kb_in, filters, n = [], [], len(fotos)
    clip = (DUR + XF * (n - 1)) / n
    frames = round(clip * FPS)
    for k, f in enumerate(fotos):
        pad = os.path.join(werk, f"f{k}.jpg")
        fx, fy = voorberei_foto(os.path.join(basis, f["pad"]), pad, float(f.get("fx", 0.5)), float(f.get("fy", 0.5)))
        kb_in += ["-loop", "1", "-t", f"{clip:.3f}", "-i", pad]
        filters.append(
            f"[{k}:v]scale=4320:7680,zoompan=z='1+0.08*on/{frames}':x='(iw-iw/zoom)*{fx:.4f}':"
            f"y='(ih-ih/zoom)*{fy:.4f}':d={frames}:s=1080x1920:fps={FPS},setsar=1,format=yuv420p[p{k}]")
    last = "p0"
    for k in range(1, n):
        off = k * (clip - XF)
        filters.append(f"[{last}][p{k}]xfade=transition=fade:duration={XF}:offset={off:.3f}[x{k}]")
        last = f"x{k}"

    teken_raampies(spec, raam)
    musiek = os.path.join(HIER, spec.get("musiek", "musiek-sonnig.mp3"))
    ov, mu = n, n + 1
    filters.append(f"[{last}][{ov}:v]overlay=0:0:format=auto,format=yuv420p[v]")
    filters.append(f"[{mu}:a]atrim=0:{DUR},afade=t=in:d=0.08,afade=t=out:st={DUR - 1.4}:d=1.4,"
                   f"loudnorm=I=-16:TP=-1.5:LRA=11,aresample=44100[a]")
    cmd = [ff, "-y", "-loglevel", "error", *kb_in,
           "-framerate", str(FPS), "-i", os.path.join(raam, "%04d.png"), "-i", musiek,
           "-filter_complex", ";".join(filters), "-map", "[v]", "-map", "[a]", "-t", str(DUR),
           "-c:v", "libx264", "-preset", spec.get("preset", "medium"), "-crf", "19",
           "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", uit]
    subprocess.run(cmd, check=True)
    shutil.rmtree(werk, ignore_errors=True)
    print("ok", uit)


if __name__ == "__main__":
    main()
