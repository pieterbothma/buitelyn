"""Skryf regstellings.json (wat transkribeer.mjs by elke herbou toepas) uit die werkgids se regstel.json:
  {"per":     {"39": "die hele segment soos dit werklik gesê is", "139": ""},   # "" = weg (naat-dubbel)
   "globaal": [["\\\\bPWC\\\\b", "g", "PwC"], ["\\\\bJames\\\\s+Brent\\\\s+Styan\\\\b", "gi", "James-Brent Styan"]],
   "notas":   {"39": "greep 164: begin by 'Watter'"}}                          # bewys; word geïgnoreer

Per-segment-reëls word aan die HELE ou segment geanker (^...$) uit transkripsie-voor-regstel.json —
die ONGEREGTE indekse. Nie die herboude lêer nie: tye-toepas.py gooi leë naat-dubbels weg en skuif
die indekse. Daardie momentopname word hier gemaak as dit nog nie bestaan nie, maar net solank die
transkripsie nog rou is.

Die regstellings loop VOOR transkribeer.mjs se hoofletter-pas: 'n segment se eerste woord is nog
klein, so 'n globale reël kry "gi", nie "g" nie. Die hoofletter-pas lees "..." as sinseinde —
skryf 'n komma as die sin op die volgende reël voortloop. Die stopwoord-strook (uh/um, wat
anders as onderskrif inbrand) en 'n los leesteken-begin kom altyd laaste."""
import json, os, re, shutil, sys
VOOR = "transkripsie-voor-regstel.json"
if not os.path.exists(VOOR):
    if os.path.exists("regstellings.json") or os.path.exists("transkripsie-ongetyd.json"):
        sys.exit(f"{VOOR} ontbreek en die transkripsie is reeds geregstel of getyd — vee regstellings.json "
                 "uit, loop transkribeer.mjs (rou herbou uit die kas), en loop dan hierdie skrip weer.")
    shutil.copy("transkripsie-sekondes.json", VOOR)
    print(f"{VOOR} gemaak")
segs = json.load(open(VOOR))
d = json.load(open("regstel.json"))
reëls = []
for i, nuut in d.get("per", {}).items():
    i = int(i)
    if not 0 <= i < len(segs): sys.exit(f"per #{i}: buite die transkripsie ({len(segs)} segmente)")
    reëls.append([r"^\s*" + re.escape(segs[i]["teks"]) + r"\s*$", "i", nuut])
reëls += d.get("globaal", [])
reëls += [
  [r"\s*\b(uh|um|uhm)\b,?", "gi", ""],
  [r"^\s*[.,]\s*", "g", ""],
]
json.dump(reëls, open("regstellings.json", "w"), ensure_ascii=False, indent=1)
print(len(reëls), "reëls")
