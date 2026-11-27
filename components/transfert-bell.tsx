"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { createBrowserClient } from "@supabase/ssr";

// À placer dans votre barre du haut : <TransfertBell />
export default function TransfertBell() {
  const sb = useMemo(
    () =>
      createBrowserClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
      ),
    []
  );
  const [nb, setNb] = useState(0);

  useEffect(() => {
    let actif = true;

    async function compter() {
      const { data: auth } = await sb.auth.getUser();
      if (!auth.user) return;
      const { data: me } = await sb
        .from("profiles")
        .select("etablissement_id")
        .eq("id", auth.user.id)
        .single();
      if (!me) return;

      const { data } = await sb
        .from("transferts_eleves")
        .select("statut, etablissement_origine_id, etablissement_destination_id, vue_destination");

      const total = (data ?? []).filter((t) => {
        // Demandes reçues à traiter
        if (t.etablissement_origine_id === me.etablissement_id) return t.statut === "en_attente";
        // Réponses reçues : acceptée (à inscrire) ou refusée (pas encore lue)
        return t.statut === "acceptee" || (t.statut === "refusee" && !t.vue_destination);
      }).length;

      if (actif) setNb(total);
    }

    compter();
    const timer = setInterval(compter, 60000);
    return () => {
      actif = false;
      clearInterval(timer);
    };
  }, [sb]);

  return (
    <Link
      href="/transferts"
      aria-label={nb ? `${nb} demandes de transfert à traiter` : "Transferts d'élèves"}
      className="relative inline-flex h-10 w-10 items-center justify-center rounded-full hover:bg-white/10"
    >
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M17 3l4 4-4 4" />
        <path d="M3 7h18" />
        <path d="M7 21l-4-4 4-4" />
        <path d="M21 17H3" />
      </svg>
      {nb > 0 && (
        <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-orange-500 px-1 text-xs font-semibold text-white">
          {nb}
        </span>
      )}
    </Link>
  );
}