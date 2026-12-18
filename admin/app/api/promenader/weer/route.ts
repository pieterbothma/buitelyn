import { after, NextResponse, type NextRequest } from "next/server";
import { Sandbox } from "@vercel/sandbox";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { supabaseServer } from "@/lib/supabase/server";
import { supabaseService } from "@/lib/supabase/service";
import { valideerSpec, vandagSast } from "@/lib/weer";

export const maxDuration = 300;

/* Promenader weer-video. Die blaaier stuur die spec + 1-3 verkleinde foto's;
   ons render in 'n Vercel Sandbox (python3.13 + statiese ffmpeg) met
   assets/weer/weer_video.py — dieselfde skrip wat Piet se goedgekeurde reel
   van 30 Nov gemaak het, sodat die admin en die verwysing nie kan uiteenloop
   nie. ~60s: ±25s om ffmpeg te installeer, ±35s render op 4 vCPU's.

   Vercel se liggaamslimiet is 4,5MB, daarom verklein die blaaier elke foto
   tot hoogstens 1440×2560 JPEG voor die oplaai. */

const ASSETS = path.join(process.cwd(), "assets/weer");
const MAKS_FOTO = 1_600_000;
/* Elke Sandbox-roep kry 'n deadline binne een begroting onder maxDuration.
   18 Dec 2026: die Sandbox-API het twee keer gehang (een keer voor die oplaai,
   een keer ná die oplaai in stop()); die funksie het tot 300s geloop en Vercel
   se 504 (nie JSON nie) het in die blaaier as "bediener-fout 504" gewys. */
const BEGROTING = 270_000;

class TeLank extends Error {}

export async function POST(request: NextRequest) {
  const begin = Date.now();
  const sek = () => ((Date.now() - begin) / 1000).toFixed(1);
  const binne = <T,>(stap: string, p: Promise<T>): Promise<T> => {
    let klok: ReturnType<typeof setTimeout> | undefined;
    const oor = Math.max(1_000, BEGROTING - (Date.now() - begin));
    const wag = new Promise<never>((_, nee) => {
      klok = setTimeout(() => nee(new TeLank(stap)), oor);
    });
    return Promise.race([p, wag])
      .then((r) => {
        console.log(`weer: ${stap} klaar op ${sek()}s`);
        return r;
      })
      .finally(() => clearTimeout(klok));
  };
  const sb = await supabaseServer();
  const {
    data: { user },
  } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ fout: "verbode" }, { status: 401 });

  const vorm = await request.formData().catch(() => null);
  if (!vorm) return NextResponse.json({ fout: "ongeldige vorm" }, { status: 400 });

  const fotos: Buffer[] = [];
  for (let i = 0; i < 3; i++) {
    const f = vorm.get(`foto${i}`);
    if (!(f instanceof File) || f.size === 0) break;
    if (f.size > MAKS_FOTO) return NextResponse.json({ fout: `Foto ${i + 1} is te groot.` }, { status: 413 });
    fotos.push(Buffer.from(await f.arrayBuffer()));
  }

  let rou: unknown;
  try {
    rou = JSON.parse(String(vorm.get("spec") ?? ""));
  } catch {
    return NextResponse.json({ fout: "ongeldige spec" }, { status: 400 });
  }
  const v = valideerSpec(rou, fotos.length);
  if ("fout" in v) return NextResponse.json({ fout: v.fout }, { status: 400 });

  const assets = await Promise.all(
    (await readdir(ASSETS))
      .filter((n) => /\.(py|ttf|png|mp3)$/.test(n))
      .map(async (n) => ({ path: `weer/${n}`, content: await readFile(path.join(ASSETS, n)) }))
  );

  let sandbox: Sandbox | null = null;
  try {
    sandbox = await binne(
      "sandbox",
      Sandbox.create({ runtime: "python3.13", resources: { vcpus: 4 }, timeout: 280_000 })
    );
    await binne("lêers", sandbox.writeFiles([
      ...assets,
      ...fotos.map((content, i) => ({ path: `werk/foto${i}.jpg`, content })),
      { path: "werk/spec.json", content: Buffer.from(JSON.stringify(v.spec)) },
    ]));

    const bash = (stap: string, cmd: string) =>
      binne(
        stap,
        (async () => {
          const r = await sandbox!.runCommand({ cmd: "bash", args: ["-c", cmd] });
          return { ok: r.exitCode === 0, uit: `${await r.stdout()}${await r.stderr()}` };
        })()
      );
    const [ff, pil] = await Promise.all([
      bash(
        "ffmpeg",
        "(sudo dnf install -y -q xz || dnf install -y -q xz) >/dev/null && curl -sL https://github.com/BtbN/FFmpeg-Builds/releases/download/latest/ffmpeg-master-latest-linux64-gpl.tar.xz -o ff.tar.xz && tar -xJf ff.tar.xz --strip-components=2 --wildcards '*/bin/ffmpeg'"
      ),
      bash("pillow", "python3 -m pip install -q pillow"),
    ]);
    if (!ff.ok) return NextResponse.json({ fout: `ffmpeg-aflaai: ${ff.uit.slice(-250)}` }, { status: 502 });
    if (!pil.ok) return NextResponse.json({ fout: `pillow: ${pil.uit.slice(-250)}` }, { status: 502 });

    const render = await bash("render", "cd werk && python3 ../weer/weer_video.py spec.json uit.mp4 ../ffmpeg");
    if (!render.ok) return NextResponse.json({ fout: `render: ${render.uit.slice(-300)}` }, { status: 502 });

    const sbx = sandbox;
    const mp4 = await binne(
      "aflaai",
      (async () => {
        const lees = await sbx.readFile({ path: "werk/uit.mp4" });
        if (!lees) return null;
        const stukke: Buffer[] = [];
        for await (const deel of lees) stukke.push(Buffer.from(deel));
        return Buffer.concat(stukke);
      })()
    );
    if (!mp4) return NextResponse.json({ fout: "geen uitset-lêer nie" }, { status: 502 });

    // Plat gids met die datum voor in die naam: die argief lys een gids, nuutste eerste.
    const pad = `promenader-weer/${vandagSast()}-${Date.now()}.mp4`;
    const { error } = await binne(
      "oplaai",
      supabaseService()
        .storage.from("konsep-fotos")
        .upload(pad, new Blob([mp4], { type: "video/mp4" }), { contentType: "video/mp4" })
    );
    if (error) return NextResponse.json({ fout: error.message }, { status: 500 });

    const url = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/konsep-fotos/${pad}`;
    return NextResponse.json({ ok: true, url, pad, grootte: mp4.length });
  } catch (fout) {
    if (fout instanceof TeLank) {
      console.error(`weer: ${fout.message} het gehang (${sek()}s)`);
      return NextResponse.json(
        { fout: "Die videodiens het te lank gevat. Probeer asseblief weer." },
        { status: 504 }
      );
    }
    console.error(`weer: ${fout instanceof Error ? fout.message : String(fout)} (${sek()}s)`);
    return NextResponse.json(
      { fout: `sandbox: ${fout instanceof Error ? fout.message : String(fout)}` },
      { status: 502 }
    );
  } finally {
    // Stop ná die antwoord: 'n stop() wat hang mag nooit 'n klaar video terughou nie.
    const sbx = sandbox;
    if (sbx) after(() => sbx.stop().catch(() => {}));
  }
}
