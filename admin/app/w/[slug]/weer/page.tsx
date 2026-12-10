import { notFound, redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { supabaseService } from "@/lib/supabase/service";
import { Shell, type Workspace } from "@/components/shell";
import { WeerStudio, type VorigeVideo } from "@/components/weer-studio";
import { haalSeepuntWeer } from "@/lib/weer-met";

export const dynamic = "force-dynamic";

export default async function Weer({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (slug !== "promenader") redirect(`/w/${slug}`);
  const sb = await supabaseServer();
  const { data: workspaces } = await sb
    .from("workspaces")
    .select("id, slug, naam, accent")
    .order("posisie");
  const active = workspaces?.find((w) => w.slug === slug);
  if (!active) notFound();

  /* Argief = die bucket self (soos oorsigte-argief): elke render is
     promenader-weer/<datum>-<ms>.mp4, so naam-aflopend is nuutste eerste. */
  const [{ data: lêers }, weer] = await Promise.all([
    supabaseService()
      .storage.from("konsep-fotos")
      .list("promenader-weer", { limit: 12, sortBy: { column: "name", order: "desc" } }),
    haalSeepuntWeer(), // vooraf ingevul; null → leë velde en die skermskoot-pad
  ]);
  const basis = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/konsep-fotos/promenader-weer`;
  const vorige: VorigeVideo[] = (lêers ?? [])
    .filter((l) => l.name.endsWith(".mp4"))
    .map((l) => ({ naam: l.name, url: `${basis}/${l.name}`, datum: l.name.slice(0, 10) }));

  return (
    <Shell workspaces={(workspaces ?? []) as Workspace[]} active={active as Workspace}>
      <h1 className="text-2xl font-extrabold tracking-tight">Weer-video</h1>
      <WeerStudio vorige={vorige} aanvanklik={weer} />
    </Shell>
  );
}
