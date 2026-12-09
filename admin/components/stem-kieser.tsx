"use client";

import { useSyncExternalStore } from "react";
import { STEM_NAME } from "@/lib/stemme";

/* Een stemkeuse vir die hele HQ: wie Appel in die oorsig-studio kies, kry hom
   ook in NIBS en die konsep-oudio. Die blaaier onthou net die NAAM; die ID
   bly op die bediener (lib/stemme.ts). */
const SLEUTEL = "hq-stem";
const VERSTEK = STEM_NAME[0];
const luisteraars = new Set<() => void>();
/* Vir wanneer die blaaier localStorage blokkeer (privaat modus): dan onthou
   die keuse net tot die blad herlaai. */
let geheue = VERSTEK;

function lees(): string {
  try {
    const n = localStorage.getItem(SLEUTEL);
    if (n && STEM_NAME.includes(n)) return n;
  } catch {}
  return geheue;
}

function luister(f: () => void) {
  luisteraars.add(f);
  return () => {
    luisteraars.delete(f);
  };
}

/* Die bediener render altyd die verstek (derde argument), die blaaier lees
   die onthoude keuse — React ruil dit ná hidrasie sonder 'n wanpassing. */
export function useStem(): [string, (n: string) => void] {
  const stem = useSyncExternalStore(luister, lees, () => VERSTEK);
  const kies = (n: string) => {
    geheue = n;
    try {
      localStorage.setItem(SLEUTEL, n);
    } catch {}
    luisteraars.forEach((f) => f());
  };
  return [stem, kies];
}

export function StemKieser({
  stem,
  opKies,
  className = "",
}: {
  stem: string;
  opKies: (n: string) => void;
  className?: string;
}) {
  return (
    <select
      aria-label="Stem"
      value={stem}
      onChange={(e) => opKies(e.target.value)}
      className={`border-2 border-ink bg-offwhite px-3 py-2 text-sm outline-none focus:border-red ${className}`}
    >
      {STEM_NAME.map((n) => (
        <option key={n} value={n}>
          {n}
        </option>
      ))}
    </select>
  );
}
