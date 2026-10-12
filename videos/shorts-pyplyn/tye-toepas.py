"""Pas die gemete reël-tye (onset-*.json) toe op transkripsie-sekondes.json.
transkribeer.mjs herbou daardie lêer uit sy kas — loop HIERDIE skrip weer ná elke herbou.
Twee peilings met verskuifde vensters (onset.mjs doen albei); 'n meting wat >3s van die
mediaan af is, of negatief, word weggegooi. Net |Δ| >= 0,3s word toegepas.

Die episode se handwerk kom uit tye.json in die werkgids (albei sleutels opsioneel):
  {"hand":   {"38": [null, 161.20], "39": [161.50, 166.10]},   # [begin, einde]; null = hou die onset-tyd
   "invoeg": [[1681.2, 1688.0, "Hy sê hierdie wespe…"], [b, e, teks, naam]],
   "notas":  {"38": "00 begin by AP se volle vraag (naat 161,43)"}}   # bewys; word geïgnoreer
"hand" pen elke short se randreëls vas op stil.py + rms.py + naat.mjs. "invoeg" is vir
reëls wat die transkripsie nooit gehad het nie: 'n beurt binne 'n ander een se segment, of
'n gat wat Gemini oorgeslaan het (2026-10-05, 28:01 — die wespe se eiers, die punchline).

Volgorde: onset → hand → leë weg → invoeg → sorteer → oorvleuel-pas. Die onset-lêers en
"hand" is aan die OORSPRONKLIKE indekse gekoppel, so die leë reëls (naat-dubbels) gaan eers
daarna weg."""
import json, glob, os, statistics
segs = json.load(open('transkripsie-sekondes.json'))
# Die onset-lêers en "hand" is INDEKS-gebonde. Loop dit op 'n reeds verwerkte lêer (leë reëls
# weg, invoeg by) en elke indeks wys na die verkeerde sin — stil, en die tye lyk steeds geldig.
# Dit het gebeur toe transkribeer.mjs sonder GEMINI_API_KEY dadelik uitgeval het.
# 'n Vars herbou bevat altyd die leë naat-dubbels (regstellings maak hulle ""); 'n verwerkte een nie.
if any(s.get('ingevoeg') for s in segs) or not any(not s['teks'].strip() for s in segs):
    raise SystemExit("transkripsie-sekondes.json is reeds verwerk — loop eers transkribeer.mjs (met GEMINI_API_KEY)")
tye = json.load(open('tye.json')) if os.path.exists('tye.json') else {}
HAND = {int(k): v for k, v in tye.get('hand', {}).items()}
INVOEG = tye.get('invoeg', [])
json.dump(segs, open('transkripsie-ongetyd.json', 'w'), ensure_ascii=False, indent=1)
m = {}
for f in sorted(glob.glob('onset-*.json') + glob.glob('onset2-*.json')):
    for k, v in json.load(open(f)).items():
        m.setdefault(int(k), []).extend(x for x in v if x['begin'] >= 0)
reg = 0
for i, s in enumerate(segs):
    v = m.get(i)
    if not v: continue
    if len(v) >= 2:
        med = statistics.median(x['begin'] for x in v)
        v = [x for x in v if abs(x['begin'] - med) <= 3]
    if not v or abs(v[0]['begin'] - s['begin']) > 6: continue
    b = statistics.mean(x['begin'] for x in v)
    ee = [x['einde'] for x in v if x.get('einde')]
    if abs(b - s['begin']) >= 0.3:
        s['begin'] = round(b, 2)
        if ee: s['einde'] = round(statistics.mean(ee), 2)
        reg += 1
for i, (b, e) in HAND.items():
    if b is not None: segs[i]['begin'] = b
    if e is not None: segs[i]['einde'] = e
leeg = [i for i, s in enumerate(segs) if not s['teks'].strip()]
segs = [s for s in segs if s['teks'].strip()]
for b, e, t, *naam in INVOEG:
    segs.append({"spreker": "man", "naam": naam[0] if naam else "AP", "begin": b, "einde": e, "teks": t, "ingevoeg": True})
segs.sort(key=lambda s: s['begin'])
for a, b in zip(segs, segs[1:]):
    if a['einde'] > b['begin'] - 0.04: a['einde'] = round(b['begin'] - 0.04, 2)
    if a['einde'] <= a['begin']: a['einde'] = round(a['begin'] + 0.5, 2)
json.dump(segs, open('transkripsie-sekondes.json', 'w'), ensure_ascii=False, indent=2)
print("leë reëls weg:", leeg)
print(reg, "reëls herstel,", len(HAND), "handtye,", len(INVOEG), "ingevoeg")
