# Buitelyn-shorts-pyplyn

Van 'n volle YouTube-episode na vertikale shorts met karaoke-onderskrifte en 'n
Buitelyn-uitro. Gebou op 26 Augustus 2026 vir die Naspers/handelsoorlog/Dolly-episode.

## Loop dit

Werk in 'n leë gids per episode — die skripte kas hulle werk daar. Die
`buitelynshorts`-skill (`~/.claude/skills/buitelynshorts`) loop hierdie stappe met
hul kontroles; hierdie README bly die kanon vir die HOEKOM.

```bash
mkdir -p ~/werk/buitelyn-<datum> && cd $_
P="$HOME/die buitelyn/videos/shorts-pyplyn"
# Elke dop-oproep: die sleutel en die episode se konteks in die omgewing.
export $(grep -E '^(GEMINI|OPENAI)_API_KEY=' "$HOME/die buitelyn/admin/.env.local" | xargs)
set -a; . ./episode.env; set +a      # vanaf stap 2

# 0. Laai die episode af (members-only: --cookies-from-browser chrome; Drive: sien die geheue)
yt-dlp -f "bv*[height<=1080][ext=mp4]+ba[ext=m4a]/b" --merge-output-format mp4 \
  -o "episode.%(ext)s" "<youtube-url>"

# 1. Klank: audio.mp3 (16k mono) vir die transkripsie en woordtye, bron.m4a (oorspronklik) vir die peilings
ffmpeg -v error -i episode.mp4 -vn -ac 1 -ar 16000 -q:a 4 audio.mp3 -y
ffmpeg -v error -i episode.mp4 -vn -c:a copy bron.m4a -y

# 2. episode.env — SHOW_KONTEKS, SHOW_BEHOU, SHOW_SPREKERS (formaat in gemini.mjs)

# 3. Transkribeer (Gemini, gestuk)          -> transkripsie-sekondes.json
node "$P/transkribeer.mjs"

# 4. Watter soort episode? (solo / tweeskoot / b-roll)  -> skootlys.json
python3 "$P/skootlys.py"
echo '[{"t":0,"uitleg":"solo","ap":null,"kant":"middel"}]' > skoot-kaart.json   # stomp; karaoke.py vereis dit

# 5. Kies shorts                            -> shorts.json (lees die volle transkripsie; die lys is 'n begin)
node "$P/kies-shorts.mjs"

# 6. Onderskrif-teks: greep.mjs / probe.mjs per short  -> regstel.json
python3 "$P/maak-regstellings.py"           # -> regstellings.json
node "$P/transkribeer.mjs"                  # herbou uit die kas, nou geregstel

# 7. Snitpunte en reël-tye: onset.mjs per short; stil.py + rms.py + naat.mjs per rand  -> tye.json
python3 "$P/tye-toepas.py"                  # ná ELKE transkribeer-herbou

# 8. Kamera: sprekers.json (onderhoud; bevestig met mondstrook.py), dan
node "$P/skote.mjs" episode.mp4 && python3 "$P/watermerk.py"

# 9. Sny hulle                              -> shorts/*.mp4
cp "$P/woordtye.py" .          # karaoke.py voer dit langs hom in
python3 "$P/karaoke.py" episode.mp4          # almal
python3 "$P/karaoke.py" episode.mp4 2 4      # of net dié indekse

# 10. Kontroleer en lewer af
node "$P/rande.mjs" shorts/*.mp4 && python3 "$P/kontakblad.py"
python3 "$P/titels.py" "<datum> (<waaroor>)" "<youtube-url>"   # -> titels.txt
```

## Die peil-helpers

Gemini se tye en etikette is 'n eerste skatting. Hierdie helpers meet na. Die
Gemini-helpers deel `gemini.mjs` (konteks uit `episode.env`, 'n tydgrens en 'n
herhaal-lus-plafon op elke oproep); almal lees `bron.m4a` in die werkgids.

| helper | vraag wat dit beantwoord |
|---|---|
| `greep.mjs <a> <duur>` | Wat word hier WERKLIK gesê, en wanneer? Vars 25-30s-transkripsie; die skeidsregter vir eiename. |
| `probe.mjs '[[a,b],…]'` | Herluister die konsep reël vir reël. Teks betroubaar, reëlnommer en spreker nie altyd nie. |
| `onset.mjs <van> <tot>` | Wanneer begin en eindig elke reël? Twee verskuifde roosters -> `onset-<van>.json`. |
| `woorde.mjs <a> <duur> "<woorde>"` | Woord-tye — 'n eerste skatting vir 'n snit, 0,35-2s af. |
| `stil.py t…` | Watter stiltes lê naby t? Maak `stiltes.txt` self. |
| `rms.py a b` | Luidheid per 50ms: waar kan 'n snit fisies val? |
| `naat.mjs t…` | Lek 'n woord oor die snit? Transkribeer [t-3,t) en [t,t+3) apart. |
| `mondstrook.py` | Wie praat? Gesig-uitsnitte van albei sprekers oor tyd. |
| `skootlys.py` | Watter uitlegte het die episode, en waar sit die gesigte? |
| `watermerk.py` | Hou die bron se watermerk heel of heeltemal uit die snit. |
| `rande.mjs` | Is 'n klaar short se eerste en laaste woord heel? |
| `kontakblad.py` | Hoe lyk elke short? 5 rame per short. |
| `titels.py` | `titels.txt` uit `shorts.json`, met die hashtag- en naamreëls afgedwing. |

**'n Snitpunt is reg as twee bronne saamstem**: 'n `rms.py`-dip waar `naat.mjs`
niks van die volgende woord in die ná-greep hoor nie. Gemini laat woorde aan
albei rande van 'n greep val, so 'n "skoon" naat op sy eie bewys niks.

Die episode se handwerk is data in die werkgids, nie kode nie: `regstel.json`
(teks, formaat in `maak-regstellings.py`) en `tye.json` (snitpunte en ingevoegde
reëls, formaat in `tye-toepas.py`). Albei is aan die ONGEREGTE indekse gekoppel.

## Wat elke stuk doen, en hoekom dit so is

**`transkribeer.mjs`** — Gemini, maar in vensters van 30s met 2s oorvleueling.
Een oproep oor die hele lêer dryf: gemeet -0,2s by 7s en +8,7s by 299s. Gemini
skat tydstempels deur te luister; oor 'n kort venster met 'n BEKENDE begintyd
kan die fout nie opbou nie. Elke venster se uitslag word gekas, want Gemini is
nie-deterministies en 'n volle herlopie ruil net een defek vir 'n ander.

**`skoot-kaart.mjs`** — vra Gemini per raam (elke 5s) watter uitleg dit is en
waar AP horisontaal sit. Die episode het drie uitlegte, en hulle vra
verskillende snitte:

| uitleg | % van die episode | AP se x | 9:16-snit |
|---|---|---|---|
| `solo` | 53% | 0,50 | middel |
| `split` | 33% | 0,25 | links |
| `broll` | 14% | — | geen AP |

**`kies-shorts.mjs`** — Gemini kies 8 oomblikke uit die transkripsie, en die
skoot-kaart word langsaan gesit sodat 'n kandidaat wat oor 'n uitleg-grens val
gemerk word.

**`woordtye.py`** — die woordtye vir die karaoke. Nie 'n suiwer skatting nie en
nie 'n suiwer meting nie:

- Suiwer skatting (duur eweredig oor die woorde) dryf binne 'n segment en spring
  reg by die volgende — presies "dit verloor sync, dan tel dit weer op". Die
  spreektempo wissel 0,15s tot 0,59s per woord tussen segmente, 3,9x.
- Suiwer meting (kies die n-1 stilste rame) is erger. In een segment van 16
  woorde is daar net 13 stil stukkies, en die meeste is 30-90ms — dit is
  plofklanke BINNE woorde. Spraak loop aanmekaar; dwing jy 15 grense af, versin
  jy gapings wat nie bestaan nie.

Dit anker dus by pouses langer as 150ms (regte grense) en skat tussenin. Op een
short het dit die ankers van 14 na 36 gebring.

**`karaoke.py`** — sny 16:9 na 9:16 met AP se gesig VOL in die raam, teken die
onderskrifte as PNG's, en plak die uitro agteraan.

## Dinge wat jou sal byt

**Geen libass op hierdie masjien nie.** `ffmpeg -filters` het nie `subtitles`
of `ass` nie. Daarom word die onderskrifte as PNG's geteken en as EEN
deursigtige QTRLE-baan oorgelê. Dit is boonop beter vir die handelsmerk: ons
beheer League Spartan en die rand presies.

**Monstertempo moet pas.** Die bron is 44,1kHz. 'n Uitro met `anullsrc=r=48000`
oorleef die `-c copy`-saamvoeg nie: concat hersample nie, dit plak net, en die
klank rek met 1,088. Die video was 51,7s en die klank 56,3s. `karaoke.py` lees
nou die kern se tempo met ffprobe en pas die uitro daarby aan.

**Split-skote kan nie heeltemal reg gesny word nie.** Die bron se eie oorlegsels
sit op x 72-585 (logo bo-links, borg-blok onder-links). Om hulle uit te sluit
moet die snit by x >= 599 begin — maar in 'n split-skoot sit AP op x ~ 480. 'n
9:16-snit kan dus AP wys OF die oorlegsels uitsluit, nooit albei nie. Dit is nie
'n fout in die kode nie; die raam is vir 16:9 gekomponeer.

> **Die permanente oplossing lê in die 16:9-sjabloon**: skuif die logo en die
> borg-blok na regs of na die middel, en elke toekomstige episode word ten volle
> snybaar, ook die split-skote.

**CRF 23, nie 19 nie.** 'n 52s-short op CRF 19 is 32MB; elke platform herkodeer
in elk geval. CRF 23 gee 19MB wat ná hulle herkodering presies dieselfde lyk.

## Nog oop

- Die reaksie-uitknipsels vir die duimnael-gereedskap is ~1,8MB elk en satori
  haal hulle by ELKE render weer af. Saampers sal die voorskou vinniger maak.
