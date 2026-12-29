import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { cronGeweier } from "@/lib/cron-hek";

export const maxDuration = 300;

/* SENS Vertaal — elke uur (op die halfuur) gedurende beursdae. Bron: Sharenet se vrye
   SENS-blad (lys + volteks in 'n <pre>-blok). Nuwe items met 'n JSE-kode
   word gehaal, Gemini klassifiseer + skryf een Afrikaanse sin, en
   gekoppelde gebruikers wie se aandele aankondig, kry 'n bot-boodskap. */

/* Sharenet rebuilt its site in Nuxt around 19-21 Dec 2026: /v3/sens.php now
   redirects to /sens and the old <tr>/sens-story-link markup is gone, so the
   list parsed empty from 18 Dec until the fix on 29 Dec. The page embeds each
   day's announcements as structured data (__NUXT_DATA__); we read that, not the
   HTML table. The full text is still in a <pre> on the detail page. */
const BRON = "https://www.sharenet.co.za";
const UA = { "user-agent": "Mozilla/5.0 (compatible; BuitelynSens/1.0)" };
const MAKS_PER_LOPIE = 25;
const DAG = /^\d{4}-\d{2}-\d{2}$/;
// Ordinary shares have a 3-character code (NPN, S32). Notes, ETFs and other
// instruments (AMB722, STX40, ETF5IT) were left out by the old parser too.
const AANDEELKODE = /^[A-Z][A-Z0-9]{2}$/;
// /sens only shows today; also read a few days back so announcements after the
// last evening run, or over a weekend, are not lost.
const DAE_TERUG = 3;

const TIPES = ["resultate", "dividend", "direkteure", "transaksie", "terugkoop", "notering", "agv", "kennisgewing"] as const;

type LysItem = { sensId: string; tyd: string; kode: string | null; maatskappy: string; titel: string; skakel: string };
type SharenetItem = { sensId?: string; datetime?: string; code?: string; company?: string; headline?: string };

/** Nuxt 3's "devalue" payload is one flat array in which every value is an index
 *  into another entry. Resolve it into a plain object and return its `data`. */
function nuxtData(html: string): Record<string, unknown> | null {
  const m = html.match(/<script[^>]*id="__NUXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  if (!m) return null;
  let a: unknown[];
  try {
    a = JSON.parse(m[1]);
  } catch {
    return null;
  }
  const kas = new Map<number, unknown>();
  const los = (i: unknown): unknown => {
    if (typeof i !== "number" || i < 0 || i >= a.length) return null;
    if (kas.has(i)) return kas.get(i);
    const v = a[i];
    if (Array.isArray(v)) {
      // ["ShallowReactive", n] etc. are wrappers; other typed values (Date, Set) are not needed here
      if (typeof v[0] === "string") return /^(Shallow)?(Reactive|Ref)$/.test(v[0]) ? los(v[1]) : null;
      const uit: unknown[] = [];
      kas.set(i, uit);
      for (const x of v) uit.push(los(x));
      return uit;
    }
    if (v && typeof v === "object") {
      const uit: Record<string, unknown> = {};
      kas.set(i, uit);
      for (const [k, x] of Object.entries(v)) uit[k] = los(x);
      return uit;
    }
    return v;
  };
  const wortel = los(0) as { data?: Record<string, unknown> } | null;
  return wortel?.data ?? null;
}

function naLysItem(i: SharenetItem | null | undefined): LysItem | null {
  if (!i?.sensId || !i.headline) return null;
  const dt = i.datetime ?? "";
  const tyd = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(dt)
    ? `${dt.slice(0, 10)}T${dt.slice(11, 16)}:00+02:00`
    : new Date().toISOString();
  return {
    sensId: i.sensId,
    tyd,
    kode: i.code && AANDEELKODE.test(i.code) ? i.code : null,
    maatskappy: (i.company ?? "").trim(),
    titel: i.headline.trim(),
    skakel: `${BRON}/sens/${encodeURIComponent(i.sensId)}`,
  };
}

/** One day's list. `gevind` = the page carried SENS data (even on a quiet day). */
async function haalDag(datum: string | null): Promise<{ items: LysItem[]; status: number; gevind: boolean }> {
  const res = await fetch(datum ? `${BRON}/sens?date=${datum}` : `${BRON}/sens`, { headers: UA, cache: "no-store" }).catch(
    () => null
  );
  if (!res?.ok) return { items: [], status: res?.status ?? 0, gevind: false };
  const data = nuxtData(await res.text());
  const blad = Object.entries(data ?? {}).find(([k]) => k === "sensPage" || k.startsWith("sensPage:"))?.[1] as
    | { items?: SharenetItem[] }
    | undefined;
  const items = (blad?.items ?? []).map(naLysItem).filter((x): x is LysItem => x !== null);
  return { items, status: res.status, gevind: Array.isArray(blad?.items) };
}

/** For a day whose list is no longer served (Sharenet keeps about a week): walk the
 *  announcements one by one (YYYYMMDD + sequence + "A") until 10 misses in a row. */
async function haalUitArtikels(datum: string): Promise<LysItem[]> {
  const basis = datum.replace(/-/g, "");
  const uit: LysItem[] = [];
  let mis = 0;
  for (let seq = 1; seq <= 400 && mis < 10; seq += 10) {
    const blok = await Promise.all(
      Array.from({ length: 10 }, (_, k) => seq + k).map(async (n) => {
        const id = `${basis}${String(n).padStart(4, "0")}A`;
        const res = await fetch(`${BRON}/sens/${id}`, { headers: UA, cache: "no-store" }).catch(() => null);
        if (!res?.ok) return null;
        return naLysItem(nuxtData(await res.text())?.[`sensArticle:${id}`] as SharenetItem | undefined);
      })
    );
    for (const i of blok) {
      if (i) {
        uit.push(i);
        mis = 0;
      } else mis++;
    }
  }
  return uit;
}

function sastDag(dae: number): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Johannesburg" }).format(
    new Date(Date.now() - dae * 86_400_000)
  );
}

async function haalVolteks(skakel: string): Promise<string> {
  try {
    const res = await fetch(skakel, { headers: UA, cache: "no-store" });
    if (!res.ok) return "";
    const pre = (await res.text()).match(/<pre[^>]*>([\s\S]*?)<\/pre>/);
    if (!pre) return "";
    return pre[1]
      .replace(/<[^>]+>/g, "")
      .replace(/&quot;/g, '"')
      .replace(/&amp;/g, "&")
      .replace(/&#?\w+;/g, " ")
      .slice(0, 7000);
  } catch {
    return "";
  }
}

async function klassifiseer(items: { titel: string; maatskappy: string; teks: string }[]): Promise<{ tipe: string; opsomming: string }[]> {
  const lys = items
    .map((i, n) => `--- ITEM ${n + 1}: ${i.maatskappy} — ${i.titel}\n${i.teks.slice(0, 3500)}`)
    .join("\n\n");
  const prompt = `Hier is ${items.length} JSE SENS-aankondigings. Vir ELKE item, gee:
1. "tipe": presies een van ${TIPES.join(", ")}. (resultate=finansiële resultate/trading statements; dividend=dividende/uitkerings/rente; direkteure=direkteurshandel/-aanstellings; transaksie=verkrygings/verkope/samesmeltings; terugkoop=aandeleterugkope; notering=noterings/delistings/nuwe effekte; agv=AJV/vergadering-uitslae; kennisgewing=alles anders)
2. "opsomming": EEN kort Afrikaanse sin (±20 woorde) wat vir 'n gewone belegger sê wat aangekondig is en hoekom dit saak maak. Geen jargon, geen simbole, syfers in mensetaal (R2,4 miljard). NOOIT Nederlandse of Duitse woorde nie.

Antwoord SLEGS met 'n JSON-lys: [{"tipe":"...","opsomming":"..."}] — presies ${items.length} items, in volgorde.

${lys}`;
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${process.env.GEMINI_API_KEY}`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.2, responseMimeType: "application/json" },
      }),
    }
  );
  if (!res.ok) throw new Error(`Gemini ${res.status}`);
  const data = await res.json();
  const rou = data?.candidates?.[0]?.content?.parts?.[0]?.text ?? "[]";
  const uit = JSON.parse(rou) as { tipe: string; opsomming: string }[];
  return items.map((_, n) => ({
    tipe: TIPES.includes((uit[n]?.tipe ?? "") as (typeof TIPES)[number]) ? uit[n].tipe : "kennisgewing",
    opsomming: (uit[n]?.opsomming ?? "").slice(0, 300) || "",
  }));
}

export async function GET(request: NextRequest) {
  const geweier = cronGeweier(request);
  if (geweier) return geweier;
  const sb = createClient(process.env.APHQ_SUPABASE_URL!, process.env.APHQ_SUPABASE_SERVICE_KEY!, {
    auth: { persistSession: false },
  });

  // ?datum=YYYY-MM-DD backfills a missed day; ?stil=1 skips bot messages for old news
  const params = request.nextUrl.searchParams;
  const datum = params.get("datum");
  if (datum && !DAG.test(datum)) return NextResponse.json({ fout: "datum moet YYYY-MM-DD wees" }, { status: 400 });
  const stil = params.get("stil") === "1";

  let alle: LysItem[] = [];
  if (datum) {
    const dag = await haalDag(datum);
    alle = dag.gevind ? dag.items : dag.status === 404 ? await haalUitArtikels(datum) : [];
    if (!dag.gevind && dag.status !== 404) return NextResponse.json({ fout: `bron ${dag.status}` }, { status: 502 });
  } else {
    const dae = await Promise.all([haalDag(null), ...Array.from({ length: DAE_TERUG }, (_, k) => haalDag(sastDag(k + 1)))]);
    // Today's page must always carry SENS data; without it Sharenet has changed its layout again.
    if (!dae[0].gevind)
      return NextResponse.json({ fout: `lys onleesbaar (bron ${dae[0].status}) — Sharenet se uitleg nagaan` }, { status: 500 });
    const uniek = new Map<string, LysItem>();
    for (const d of dae) for (const i of d.items) if (!uniek.has(i.sensId)) uniek.set(i.sensId, i);
    alle = [...uniek.values()];
  }

  // net gelyste aandele (kode) en net nuwes
  const metKode = alle.filter((i) => i.kode);
  const { data: bestaande } = await sb
    .from("sens_aankondigings")
    .select("sens_id")
    .in("sens_id", metKode.map((i) => i.sensId));
  const klaar = new Set((bestaande ?? []).map((r) => r.sens_id));
  const nuwes = metKode.filter((i) => !klaar.has(i.sensId)).slice(0, MAKS_PER_LOPIE);
  if (!nuwes.length) return NextResponse.json({ ok: true, nuut: 0, gesien: alle.length });

  // volteks + klassifikasie (een Gemini-oproep vir die hele bondel)
  const tekste = await Promise.all(nuwes.map((i) => haalVolteks(i.skakel)));
  let klas: { tipe: string; opsomming: string }[];
  try {
    klas = await klassifiseer(nuwes.map((i, n) => ({ titel: i.titel, maatskappy: i.maatskappy, teks: tekste[n] })));
  } catch {
    klas = nuwes.map(() => ({ tipe: "kennisgewing", opsomming: "" }));
  }

  const rye = nuwes.map((i, n) => ({
    sens_id: i.sensId,
    tyd: i.tyd,
    kode: i.kode,
    maatskappy: i.maatskappy,
    titel: i.titel,
    tipe: klas[n].tipe,
    opsomming: klas[n].opsomming || null,
    skakel: i.skakel,
  }));
  const { error } = await sb.from("sens_aankondigings").upsert(rye, { onConflict: "sens_id" });
  if (error) return NextResponse.json({ fout: error.message }, { status: 500 });

  // Dividend-items: onttrek gestruktureerde datums/bedrag vir die kalender
  const dividende = rye
    .map((r, n) => ({ r, teks: tekste[n] }))
    .filter((x) => x.r.tipe === "dividend" && x.teks);
  if (dividende.length) {
    try {
      const dPrompt = `Hier is ${dividende.length} JSE-dividend-aankondigings. Onttrek vir ELKE item:
- "bedrag_sent": die dividend in SENT per aandeel (bv. 190 vir 190 sent; as net rand gegee, skakel om; null as onduidelik)
- "ldt": laaste dag om te verhandel ("last day to trade", LDT) as YYYY-MM-DD (null as afwesig)
- "betaaldatum": betaaldatum ("payment date") as YYYY-MM-DD (null as afwesig)
Antwoord SLEGS met 'n JSON-lys van presies ${dividende.length} objekte in volgorde.

${dividende.map((x, n) => `--- ITEM ${n + 1}: ${x.r.maatskappy}\n${x.teks.slice(0, 3000)}`).join("\n\n")}`;
      const dRes = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${process.env.GEMINI_API_KEY}`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: dPrompt }] }],
            generationConfig: { temperature: 0, responseMimeType: "application/json" },
          }),
        }
      );
      if (dRes.ok) {
        const dData = await dRes.json();
        const uit = JSON.parse(dData?.candidates?.[0]?.content?.parts?.[0]?.text ?? "[]") as {
          bedrag_sent: number | null;
          ldt: string | null;
          betaaldatum: string | null;
        }[];
        const geldig = /^\d{4}-\d{2}-\d{2}$/;
        const kalenderRye = dividende
          .map((x, n) => ({
            sens_id: x.r.sens_id,
            kode: x.r.kode!,
            maatskappy: x.r.maatskappy,
            bedrag_sent: typeof uit[n]?.bedrag_sent === "number" ? uit[n].bedrag_sent : null,
            ldt: uit[n]?.ldt && geldig.test(uit[n].ldt!) ? uit[n].ldt : null,
            betaaldatum: uit[n]?.betaaldatum && geldig.test(uit[n].betaaldatum!) ? uit[n].betaaldatum : null,
          }))
          .filter((r) => r.ldt || r.betaaldatum || r.bedrag_sent);
        if (kalenderRye.length) {
          await sb.from("dividend_kalender").upsert(kalenderRye, { onConflict: "sens_id" });
        }
      }
    } catch {
      /* kalender is opsioneel — SENS-vloei mag nie breek nie */
    }
  }

  // Bot: eie-aandeel-kennisgewings (kode → .JO-simbool in portefeulje/dophou)
  let gestuur = 0;
  if (process.env.TELEGRAM_BOT_TOKEN && !stil) {
    const simbole = nuwes.map((i) => `${i.kode}.JO`);
    const [{ data: intekenare }, { data: houdings }, { data: dop }] = await Promise.all([
      sb.from("telegram_koppelinge").select("user_id, chat_id").not("chat_id", "is", null).eq("sens", true),
      sb.from("portefeuljes").select("user_id, simbool").in("simbool", simbole),
      sb.from("dophou").select("user_id, simbool").in("simbool", simbole),
    ]);
    const eie = new Map<string, Set<string>>();
    for (const r of [...(houdings ?? []), ...(dop ?? [])]) {
      const stel = eie.get(r.user_id) ?? new Set<string>();
      stel.add(r.simbool);
      eie.set(r.user_id, stel);
    }
    for (const g of intekenare ?? []) {
      const myne = rye.filter((r) => eie.get(g.user_id)?.has(`${r.kode}.JO`));
      if (!myne.length) continue;
      const blokke = myne.map(
        (r) => `⭐ <b>${r.maatskappy.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</b> het op SENS aangekondig:\n${(r.opsomming ?? r.titel).replace(/&/g, "&amp;").replace(/</g, "&lt;")}`
      );
      const res = await fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          chat_id: g.chat_id,
          text: [`🔴 ${blokke.join("\n\n")}`, "", "Alles: buitelyn.com/markte?blad=sens"].join("\n"),
          parse_mode: "HTML",
          disable_web_page_preview: true,
        }),
      }).catch(() => null);
      if (res?.ok) gestuur++;
    }
  }

  return NextResponse.json({ ok: true, nuut: rye.length, gestuur, tipes: rye.map((r) => `${r.kode}:${r.tipe}`) });
}
