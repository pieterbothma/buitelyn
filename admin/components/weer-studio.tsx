"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { haalWeer, leesWeer } from "@/app/actions-weer";
import { MET_KREDIET } from "@/lib/weer-met";
import {
  IKONE,
  MAKS_TOESTAND,
  MUSIEK,
  bouSpec,
  vandagSast,
  type Ink,
  type Musiek,
  type Taal,
  type WeerData,
} from "@/lib/weer";

export type VorigeVideo = { naam: string; url: string; datum: string };
type Foto = { id: string; blob: Blob; url: string; fx: number; fy: number };

const LEEG: WeerData = {
  datum: vandagSast(),
  huidig: 20,
  hoog: null,
  laag: null,
  toestand_en: "",
  toestand_af: "",
  vanaand_en: "",
  vanaand_af: "",
  ikoon: "son",
};

/* Verklein in die blaaier: Vercel se liggaamslimiet is 4,5MB en server actions
   s'n 1MB. 'n Foon-foto van 4MB word ±400KB sonder sigbare verlies by 1080p. */
async function verklein(leer: File, maksW: number, maksH: number, q = 0.88): Promise<Blob> {
  const bmp = await createImageBitmap(leer, { imageOrientation: "from-image" });
  const s = Math.min(1, maksW / bmp.width, maksH / bmp.height);
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * s);
  c.height = Math.round(bmp.height * s);
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  return new Promise((ok, nee) => c.toBlob((b) => (b ? ok(b) : nee(new Error("kon nie verklein nie"))), "image/jpeg", q));
}

const etiket = "text-[11px] font-extrabold uppercase tracking-[.14em]";
const veld = "border-2 border-ink bg-offwhite px-2 py-1.5 text-sm outline-none focus:border-red";
const knop = "border-2 border-ink px-3 py-1.5 text-sm font-semibold hover:bg-paper disabled:opacity-50";
const keuse = (aan: boolean) =>
  `border-2 border-ink px-3 py-1.5 text-sm font-semibold ${aan ? "bg-ink text-offwhite" : "hover:bg-paper"}`;

export function WeerStudio({ vorige, aanvanklik }: { vorige: VorigeVideo[]; aanvanklik: WeerData | null }) {
  const [weer, setWeer] = useState<WeerData>(aanvanklik ?? LEEG);
  /* Waar die syfers vandaan kom: MET Norway (outomaties) of AP se skermskoot.
     Net MET vra 'n krediet in die byskrif. */
  const [bron, setBron] = useState<"met" | "skermskoot" | null>(aanvanklik ? "met" : null);
  const [gekopieer, setGekopieer] = useState(false);
  const [taal, setTaal] = useState<Taal>("en");
  const [ink, setInk] = useState<Ink>("swart");
  const [musiek, setMusiek] = useState<Musiek>(MUSIEK[0].leer);
  const [fotos, setFotos] = useState<Foto[]>([]);
  const [fout, setFout] = useState<string | null>(null);
  const [lees, beginLees] = useTransition();
  const [render, setRender] = useState<{ begin: number } | null>(null);
  const [sekondes, setSekondes] = useState(0);
  const [video, setVideo] = useState<string | null>(null);
  const skermRef = useRef<HTMLInputElement>(null);
  const fotoRef = useRef<HTMLInputElement>(null);
  const speler = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    if (!render) return;
    const t = setInterval(() => setSekondes(Math.round((Date.now() - render.begin) / 1000)), 1000);
    return () => clearInterval(t);
  }, [render]);

  // Objek-URL's vrylaat wanneer die blad toemaak
  const fotoUrls = useRef<string[]>([]);
  useEffect(() => {
    fotoUrls.current = fotos.map((f) => f.url);
  }, [fotos]);
  useEffect(() => () => fotoUrls.current.forEach((u) => URL.revokeObjectURL(u)), []);

  function stel<K extends keyof WeerData>(k: K, v: WeerData[K]) {
    setWeer((w) => ({ ...w, [k]: v }));
  }

  function laaiSkermskoot(leer: File | undefined) {
    if (!leer) return;
    setFout(null);
    beginLees(async () => {
      try {
        const klein = await verklein(leer, 1400, 2400, 0.85);
        const vorm = new FormData();
        vorm.set("leer", new File([klein], "weer.jpg", { type: "image/jpeg" }));
        const r = await leesWeer(vorm);
        if ("fout" in r) return setFout(r.fout);
        setWeer(r.data);
        setBron("skermskoot");
      } catch (e) {
        setFout(e instanceof Error ? e.message : String(e));
      }
    });
  }

  function haalMet() {
    setFout(null);
    beginLees(async () => {
      const r = await haalWeer();
      if ("fout" in r) return setFout(r.fout);
      setWeer(r.data);
      setBron("met");
    });
  }

  async function voegFotosBy(lys: FileList | null) {
    if (!lys) return;
    setFout(null);
    const nuwe: Foto[] = [];
    for (const leer of Array.from(lys).slice(0, 3 - fotos.length)) {
      try {
        const blob = await verklein(leer, 1440, 2560);
        nuwe.push({ id: crypto.randomUUID(), blob, url: URL.createObjectURL(blob), fx: 0.5, fy: 0.5 });
      } catch {
        setFout(`Kon ${leer.name} nie lees nie.`);
      }
    }
    setFotos((f) => [...f, ...nuwe].slice(0, 3));
  }

  function skuif(i: number, d: -1 | 1) {
    setFotos((f) => {
      const n = [...f];
      [n[i], n[i + d]] = [n[i + d], n[i]];
      return n;
    });
  }

  function verwyder(i: number) {
    setFotos((f) => {
      URL.revokeObjectURL(f[i].url);
      return f.filter((_, k) => k !== i);
    });
  }

  function fokus(i: number, e: React.MouseEvent<HTMLButtonElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    const fx = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
    const fy = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
    setFotos((f) => f.map((x, k) => (k === i ? { ...x, fx, fy } : x)));
  }

  function luister(leer: Musiek) {
    const a = speler.current;
    if (!a) return;
    if (!a.paused && a.dataset.leer === leer) return a.pause();
    a.src = `/api/promenader/weer/musiek?l=${leer}`;
    a.dataset.leer = leer;
    a.play().catch(() => {});
  }

  async function maakVideo() {
    setFout(null);
    setVideo(null);
    const spec = bouSpec(
      weer,
      taal,
      ink,
      musiek,
      fotos.map((f) => ({ pad: "", fx: f.fx, fy: f.fy }))
    );
    const vorm = new FormData();
    vorm.set("spec", JSON.stringify(spec));
    fotos.forEach((f, i) => vorm.set(`foto${i}`, new File([f.blob], `foto${i}.jpg`, { type: "image/jpeg" })));
    setSekondes(0);
    setRender({ begin: Date.now() });
    try {
      const res = await fetch("/api/promenader/weer", { method: "POST", body: vorm });
      const d = await res.json().catch(() => ({
        fout:
          res.status === 504
            ? "Die video het te lank gevat. Probeer asseblief weer."
            : `bediener-fout ${res.status}`,
      }));
      if (!res.ok || !d.url) setFout(d.fout ?? `fout ${res.status}`);
      else setVideo(d.url);
    } catch (e) {
      setFout(e instanceof Error ? e.message : String(e));
    } finally {
      setRender(null);
    }
  }

  const af = taal === "af";
  const toestand = af ? weer.toestand_af : weer.toestand_en;
  const vanaand = af ? weer.vanaand_af : weer.vanaand_en;
  const kan = fotos.length > 0 && Number.isFinite(weer.huidig) && toestand.trim() !== "" && !render;

  return (
    <div className="mt-6 max-w-4xl space-y-10">
      {/* 1 — Weer */}
      <section>
        <div className="flex flex-wrap items-center gap-3">
          <span className={etiket}>
            Weer{bron === "met" ? " · MET Norway" : bron === "skermskoot" ? " · skermskoot" : ""}
          </span>
          <button type="button" className={knop} disabled={lees} onClick={haalMet}>
            {lees ? "Besig…" : "Kry Seepunt se weer"}
          </button>
          <button type="button" className={knop} disabled={lees} onClick={() => skermRef.current?.click()}>
            {bron === "skermskoot" ? "Vervang weer-skermskoot" : "Laai weer-skermskoot op"}
          </button>
          <input
            ref={skermRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              laaiSkermskoot(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <label className="col-span-2 flex flex-col gap-1 sm:col-span-1">
            <span className={etiket}>Datum</span>
            <input type="date" className={veld} value={weer.datum} onChange={(e) => stel("datum", e.target.value)} />
          </label>
          {(
            [
              ["huidig", "Nou °C"],
              ["hoog", "Hoog °C"],
              ["laag", "Laag °C"],
            ] as const
          ).map(([k, naam]) => (
            <label key={k} className="flex flex-col gap-1">
              <span className={etiket}>{naam}</span>
              <input
                type="number"
                className={veld}
                value={weer[k] ?? ""}
                onChange={(e) => {
                  const v = e.target.value === "" ? null : Number(e.target.value);
                  if (k === "huidig") stel("huidig", v ?? 0);
                  else stel(k, v);
                }}
              />
            </label>
          ))}
        </div>

        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1">
            <span className={etiket}>Toestand · {af ? "Afrikaans" : "English"}</span>
            <input
              className={veld}
              maxLength={MAKS_TOESTAND}
              value={toestand}
              onChange={(e) => stel(af ? "toestand_af" : "toestand_en", e.target.value)}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className={etiket}>Vanaand · {af ? "Afrikaans" : "English"}</span>
            <input
              className={veld}
              maxLength={28}
              value={vanaand}
              onChange={(e) => stel(af ? "vanaand_af" : "vanaand_en", e.target.value)}
            />
          </label>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          {IKONE.map((i) => (
            <button key={i.waarde} type="button" className={keuse(weer.ikoon === i.waarde)} onClick={() => stel("ikoon", i.waarde)}>
              {i.naam}
            </button>
          ))}
        </div>
      </section>

      {/* 2 — Foto's */}
      <section>
        <div className="flex flex-wrap items-center gap-3">
          <span className={etiket}>Foto&apos;s · {fotos.length}/3</span>
          <button type="button" className={knop} disabled={fotos.length >= 3} onClick={() => fotoRef.current?.click()}>
            Voeg foto by
          </button>
          <input
            ref={fotoRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => {
              voegFotosBy(e.target.files);
              e.target.value = "";
            }}
          />
        </div>
        {fotos.length ? (
          <ol className="mt-4 flex flex-wrap gap-4">
            {fotos.map((f, i) => (
              <li key={f.id} className="w-40">
                <button
                  type="button"
                  aria-label={`Fokuspunt vir foto ${i + 1}`}
                  onClick={(e) => fokus(i, e)}
                  className="relative block aspect-[9/16] w-full cursor-crosshair overflow-hidden border-2 border-ink bg-paper"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={f.url} alt="" className="size-full object-cover" draggable={false} />
                  <span
                    aria-hidden
                    className="pointer-events-none absolute size-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-offwhite bg-red shadow-[0_0_0_2px_rgba(0,0,0,.6)]"
                    style={{ left: `${f.fx * 100}%`, top: `${f.fy * 100}%` }}
                  />
                </button>
                <div className="mt-2 flex items-center gap-1">
                  <span className="mr-auto text-xs font-semibold">{i + 1}</span>
                  <button type="button" className="border border-ink px-2 text-sm disabled:opacity-30" disabled={i === 0} onClick={() => skuif(i, -1)} aria-label="Skuif links">
                    ←
                  </button>
                  <button type="button" className="border border-ink px-2 text-sm disabled:opacity-30" disabled={i === fotos.length - 1} onClick={() => skuif(i, 1)} aria-label="Skuif regs">
                    →
                  </button>
                  <button type="button" className="border border-ink px-2 text-sm" onClick={() => verwyder(i)} aria-label="Verwyder">
                    ×
                  </button>
                </div>
              </li>
            ))}
          </ol>
        ) : null}
      </section>

      {/* 3 — Video */}
      <section>
        <span className={etiket}>Video</span>
        <div className="mt-3 flex flex-wrap items-center gap-6">
          <div className="flex gap-2">
            <button type="button" className={keuse(taal === "en")} onClick={() => setTaal("en")}>English</button>
            <button type="button" className={keuse(taal === "af")} onClick={() => setTaal("af")}>Afrikaans</button>
          </div>
          <div className="flex gap-2">
            <button type="button" className={keuse(ink === "swart")} onClick={() => setInk("swart")}>Swart</button>
            <button type="button" className={keuse(ink === "wit")} onClick={() => setInk("wit")}>Wit</button>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {MUSIEK.map((m) => (
            <span key={m.leer} className="inline-flex">
              <button type="button" className={keuse(musiek === m.leer)} onClick={() => setMusiek(m.leer)}>
                {m.naam}
              </button>
              <button
                type="button"
                className="border-2 border-l-0 border-ink px-2 text-sm hover:bg-paper"
                aria-label={`Luister na ${m.naam}`}
                onClick={() => luister(m.leer)}
              >
                ▶
              </button>
            </span>
          ))}
          <audio ref={speler} className="hidden" />
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={!kan}
            onClick={maakVideo}
            className="bg-ink px-5 py-2.5 text-sm font-semibold text-offwhite hover:bg-ink/85 disabled:opacity-50"
          >
            {render ? `Besig · ${sekondes}s` : "Maak video"}
          </button>
          {fout ? <span className="text-sm text-red">{fout}</span> : null}
        </div>

        {video ? (
          <div className="mt-6 flex flex-wrap items-start gap-4">
            <video src={video} controls playsInline className="w-64 border-2 border-ink" />
            <div className="flex flex-col items-start gap-3">
              <a href={`${video}?download=promenader-weer-${weer.datum}.mp4`} className={knop}>
                Laai af
              </a>
              {bron === "met" ? (
                <div className="flex items-center gap-2">
                  <span className={etiket}>Byskrif</span>
                  <span className="text-sm">{MET_KREDIET}</span>
                  <button
                    type="button"
                    className="border border-ink px-2 text-xs font-semibold hover:bg-paper"
                    onClick={() => {
                      navigator.clipboard.writeText(MET_KREDIET).then(() => setGekopieer(true), () => {});
                    }}
                  >
                    {gekopieer ? "Gekopieer" : "Kopieer"}
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        ) : null}
      </section>

      {vorige.length ? (
        <section>
          <span className={etiket}>Vorige</span>
          <ul className="mt-3 divide-y divide-ink/15 border-y border-ink/15 text-sm">
            {vorige.map((v) => (
              <li key={v.naam} className="flex items-center gap-4 py-2">
                <span className="font-mono text-xs">{v.datum}</span>
                <a href={v.url} target="_blank" rel="noopener noreferrer" className="hover:underline">
                  Kyk
                </a>
                <a href={`${v.url}?download=${v.naam}`} className="hover:underline">
                  Laai af
                </a>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
