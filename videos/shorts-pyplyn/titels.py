"""Skryf titels.txt (die lys wat saam met die shorts afgelewer word) uit shorts.json — titel, tyd in
die episode en hashtags per short. Uit shorts.json, want 'n handgetikte lys raak verouderd: op
2026-10-07 het 7 van 13 tye nog die snitte van vóór die regstellings gewys.
Elke short kry 'n "hashtags"-veld in shorts.json ("#afrikaans #boeke #skryf"). Die reëls word hier
afgedwing, nie net onthou nie: hoogstens 3, #afrikaans eerste, en nêrens "Die Buitelyn" nie.
   python3 titels.py "<episode-datum> (<waaroor>)" <youtube-url>"""
import json, re, sys
kop, url = sys.argv[1:3]
shorts = json.load(open("shorts.json"))
tyd = lambda s: f"{int(s // 60)}:{s % 60:04.1f}"
foute, uit = [], [f"Buitelyn-shorts — episode {kop}", f"YouTube: {url}", ""]
for i, k in enumerate(shorts):
    h = k.get("hashtags", "").split()
    if not h: foute.append(f"{i:02d}: geen hashtags")
    elif len(h) > 3 or h[0] != "#afrikaans": foute.append(f"{i:02d}: {' '.join(h)} — hoogstens 3, #afrikaans eerste")
    uit += [f"{i:02d}  {k['titel']}", f"    {tyd(k['begin'])}–{tyd(k['einde'])} in die episode ({round(k['einde'] - k['begin'])}s)",
            f"    {' '.join(h)}", ""]
teks = "\n".join(uit)
if re.search(r"die\s+buitelyn", teks, re.I): foute.append('"Die Buitelyn" — die handelsmerk is net "Buitelyn"')
if foute: sys.exit("titels.txt NIE geskryf nie:\n  " + "\n  ".join(foute))
open("titels.txt", "w").write(teks)
print(teks)
