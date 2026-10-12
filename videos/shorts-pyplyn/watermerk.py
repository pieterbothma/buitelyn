"""Die bron se ingebrande Buitelyn-watermerk sit op bron-x 120-425. In 'n tweeskoot sit dit BO-OP
AP se kop, en delogo (karaoke.py se BRON_LOGO) sou sy kop smeer. Hou dit dus heel in die raam of
heeltemal uit: 'n snit wat by x in (120, 297] begin, skuif na 118 (die hele watermerk sigbaar; AP
bly in die raam tot sy middel ~600); (297, 425) skuif na 426. 'n Half-gesnyde watermerk ("n]"
links bo) is die fout wat dit voorkom.
Loop ná elke skote.mjs-lopie; idempotent. Die grense is vir die huidige 16:9-sjabloon en
AP se plek links (2026-10-07); BRON_WATERMERK="links:regs:wissel" oorskryf hulle.
   python3 watermerk.py"""
import json, os
L, R, W = (int(v) for v in os.environ.get("BRON_WATERMERK", "120:425:297").split(":"))
d = json.load(open("skote.json")); n = 0
for k, punte in d.items():
    for p in punte:
        x = p[1]
        nuut = L - 2 if L < x <= W else R + 1 if W < x < R else x
        if nuut != x: p[1] = nuut; n += 1
json.dump(d, open("skote.json", "w"))
print(n, "punte geskuif")
