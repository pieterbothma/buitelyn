import { NextResponse, type NextRequest } from "next/server";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { supabaseServer } from "@/lib/supabase/server";
import { MUSIEK } from "@/lib/weer";

/* Voorluister vir die weer-video se musiekbeddings. Die lêers leef in
   assets/weer (die sandbox kry dieselfde lêers), nie in public/ nie, so dié
   roete dien hulle net aan 'n ingetekende gebruiker. */
export async function GET(request: NextRequest) {
  const sb = await supabaseServer();
  const {
    data: { user },
  } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ fout: "verbode" }, { status: 401 });

  const leer = request.nextUrl.searchParams.get("l") ?? "";
  if (!MUSIEK.some((m) => m.leer === leer)) return NextResponse.json({ fout: "onbekend" }, { status: 404 });
  const data = await readFile(path.join(process.cwd(), "assets/weer", leer));
  return new NextResponse(new Uint8Array(data), {
    headers: { "content-type": "audio/mpeg", "cache-control": "private, max-age=86400" },
  });
}
