"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createBrowserClient } from "@supabase/ssr";

type Transfert = {
  id: string;
  numero: string;
  statut: "en_attente" | "acceptee" | "refusee" | "inscrit" | "annulee";
  eleve_nom: string;
  eleve_prenom: string;
  eleve_matricule: string;
  origine_nom: string;
  destination_nom: string;
  etablissement_origine_id: string;
  etablissement_destination_id: string;
  motif: string | null;
  motif_refus: string | null;
  created_at: string;
};

type Trouve = { eleve_id: string; nom: string; prenom: string; etablissement_nom: string };
type Classe = { id: string; nom: string };

const STATUTS: Record<string, string> = {
  en_attente: "En attente",
  acceptee: "Acceptée, à inscrire",
  refusee: "Refusée",
  inscrit: "Inscrit",
  annulee: "Annulée",
};

const COULEURS: Record<string, string> = {
  en_attente: "bg-amber-100 text-amber-800",
  acceptee: "bg-blue-100 text-blue-800",
  refusee: "bg-red-100 text-red-800",
  inscrit: "bg-emerald-100 text-emerald-800",
  annulee: "bg-slate-100 text-slate-600",
};

export default function TransfertsPage() {
  const sb = useMemo(
    () =>
      createBrowserClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
      ),
    []
  );

  const [monEtab, setMonEtab] = useState<string | null>(null);
  const [transferts, setTransferts] = useState<Transfert[]>([]);
  const [classes, setClasses] = useState<Classe[]>([]);
  const [choixClasse, setChoixClasse] = useState<Record<string, string>>({});
  const [onglet, setOnglet] = useState<"recues" | "envoyees">("recues");
  const [nouvelle, setNouvelle] = useState(false);
  const [matricule, setMatricule] = useState("");
  const [trouve, setTrouve] = useState<Trouve | null | undefined>(undefined);
  const [motif, setMotif] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; texte: string } | null>(null);
  const [occupe, setOccupe] = useState(false);

  const charger = useCallback(async () => {
    const { data: auth } = await sb.auth.getUser();
    if (!auth.user) return;
    const { data: me } = await sb.from("profiles").select("etablissement_id").eq("id", auth.user.id).single();
    setMonEtab(me?.etablissement_id ?? null);

    const { data } = await sb.from("transferts_eleves").select("*").order("created_at", { ascending: false });
    setTransferts((data as Transfert[]) ?? []);

    const { data: cl } = await sb.from("classes").select("id, nom").order("nom");
    setClasses((cl as Classe[]) ?? []);
  }, [sb]);

  useEffect(() => {
    charger();
    if (new URLSearchParams(window.location.search).get("nouvelle") === "1") {
      setOnglet("envoyees");
      setNouvelle(true);
    }
  }, [charger]);

  // Ouvrir « Envoyées » = les refus sont considérés comme lus
  useEffect(() => {
    if (onglet === "envoyees") sb.rpc("marquer_reponses_vues").then(() => {});
  }, [onglet, sb]);

  const recues = transferts.filter((t) => t.etablissement_origine_id === monEtab);
  const envoyees = transferts.filter((t) => t.etablissement_destination_id === monEtab);
  const aTraiter = recues.filter((t) => t.statut === "en_attente").length;
  const aInscrire = envoyees.filter((t) => t.statut === "acceptee").length;

  async function action(fn: () => PromiseLike<{ error: { message: string } | null }>, ok: string) {
    setOccupe(true);
    setMessage(null);
    const { error } = await fn();
    setOccupe(false);
    if (error) return setMessage({ ok: false, texte: error.message });
    setMessage({ ok: true, texte: ok });
    await charger();
  }

  async function rechercher() {
    setTrouve(undefined);
    setMessage(null);
    if (!matricule.trim()) return;
    const { data, error } = await sb.rpc("chercher_eleve_transfert", { p_matricule: matricule });
    if (error) return setMessage({ ok: false, texte: error.message });
    setTrouve((data as Trouve[])?.[0] ?? null);
  }

  async function envoyer() {
    if (!trouve) return;
    await action(
      () => sb.rpc("demander_transfert", { p_eleve_id: trouve.eleve_id, p_motif: motif || null }),
      "Demande envoyée. L'établissement actuel de l'élève va la recevoir."
    );
    setNouvelle(false);
    setMatricule("");
    setTrouve(undefined);
    setMotif("");
  }

  function refuser(id: string) {
    const raison = window.prompt("Motif du refus (facultatif) :") ?? undefined;
    if (raison === undefined) return;
    action(() => sb.rpc("repondre_transfert", { p_id: id, p_accepter: false, p_motif_refus: raison || null }), "Demande refusée.");
  }

  const champ = "w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-base";
  const liste = onglet === "recues" ? recues : envoyees;

  return (
    <main className="mx-auto max-w-xl space-y-5 p-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold text-slate-900">Transferts d'élèves</h1>
        <button
          onClick={() => {
            setNouvelle((v) => !v);
            setOnglet("envoyees");
          }}
          className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-medium text-white"
        >
          Demande de transfert
        </button>
      </div>

      {message && (
        <p className={`rounded-xl p-3 text-sm ${message.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-800"}`}>
          {message.texte}
        </p>
      )}

      {nouvelle && (
        <section className="space-y-3 rounded-2xl bg-white p-5 shadow-sm">
          <h2 className="font-semibold text-slate-900">Nouvelle demande</h2>
          <p className="text-sm text-slate-600">
            L'élève est déjà inscrit dans un autre établissement ? Saisissez son matricule.
          </p>
          <div className="flex gap-2">
            <input
              className={champ}
              placeholder="Matricule"
              value={matricule}
              onChange={(e) => setMatricule(e.target.value)}
            />
            <button onClick={rechercher} className="rounded-xl bg-slate-900 px-4 font-medium text-white">
              Chercher
            </button>
          </div>

          {trouve === null && (
            <p className="text-sm text-red-700">Aucun élève trouvé dans un autre établissement avec ce matricule.</p>
          )}
          {trouve && (
            <div className="space-y-3 rounded-xl bg-slate-50 p-3">
              <p className="font-medium text-slate-900">
                {trouve.nom} {trouve.prenom}
              </p>
              <p className="text-sm text-slate-600">Établissement actuel : {trouve.etablissement_nom}</p>
              <textarea
                className={champ}
                rows={2}
                placeholder="Motif (facultatif)"
                value={motif}
                onChange={(e) => setMotif(e.target.value)}
              />
              <button
                onClick={envoyer}
                disabled={occupe}
                className="w-full rounded-xl bg-orange-500 px-4 py-3 font-medium text-white disabled:opacity-40"
              >
                Envoyer la demande
              </button>
            </div>
          )}
        </section>
      )}

      <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
        {(
          [
            ["recues", `Reçues${aTraiter ? ` (${aTraiter})` : ""}`],
            ["envoyees", `Envoyées${aInscrire ? ` (${aInscrire})` : ""}`],
          ] as const
        ).map(([cle, libelle]) => (
          <button
            key={cle}
            onClick={() => setOnglet(cle)}
            className={`rounded-lg py-2 text-sm font-medium ${onglet === cle ? "bg-white shadow-sm" : "text-slate-600"}`}
          >
            {libelle}
          </button>
        ))}
      </div>

      {liste.length === 0 && (
        <p className="py-8 text-center text-sm text-slate-500">
          {onglet === "recues" ? "Aucune demande reçue." : "Aucune demande envoyée."}
        </p>
      )}

      <ul className="space-y-3">
        {liste.map((t) => (
          <li key={t.id} className="space-y-3 rounded-2xl bg-white p-4 shadow-sm">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-semibold text-slate-900">
                  {t.eleve_nom} {t.eleve_prenom}
                </p>
                <p className="text-sm text-slate-600">Matricule {t.eleve_matricule}</p>
              </div>
              <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium ${COULEURS[t.statut]}`}>
                {STATUTS[t.statut]}
              </span>
            </div>

            <p className="text-sm text-slate-600">
              {onglet === "recues" ? `Demandé par ${t.destination_nom}` : `Établissement actuel : ${t.origine_nom}`}
              {" · "}
              {new Date(t.created_at).toLocaleDateString("fr-FR")}
            </p>
            {t.motif && <p className="text-sm text-slate-700">Motif : {t.motif}</p>}
            {t.statut === "refusee" && t.motif_refus && (
              <p className="text-sm text-red-700">Motif du refus : {t.motif_refus}</p>
            )}

            {onglet === "recues" && t.statut === "en_attente" && (
              <>
                <p className="text-xs text-slate-500">
                  Si vous acceptez, les notes de l'élève restent dans votre établissement.
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    disabled={occupe}
                    onClick={() =>
                      action(() => sb.rpc("repondre_transfert", { p_id: t.id, p_accepter: true }), "Demande acceptée.")
                    }
                    className="rounded-xl bg-emerald-600 py-3 font-medium text-white disabled:opacity-40"
                  >
                    Accepter
                  </button>
                  <button
                    disabled={occupe}
                    onClick={() => refuser(t.id)}
                    className="rounded-xl bg-red-600 py-3 font-medium text-white disabled:opacity-40"
                  >
                    Refuser
                  </button>
                </div>
              </>
            )}

            {onglet === "envoyees" && t.statut === "acceptee" && (
              <div className="space-y-2">
                <select
                  className={champ}
                  value={choixClasse[t.id] ?? ""}
                  onChange={(e) => setChoixClasse({ ...choixClasse, [t.id]: e.target.value })}
                >
                  <option value="">Classe d'inscription</option>
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nom}
                    </option>
                  ))}
                </select>
                <button
                  disabled={occupe || !choixClasse[t.id]}
                  onClick={() =>
                    action(
                      () => sb.rpc("inscrire_eleve_transfere", { p_id: t.id, p_classe_id: choixClasse[t.id] }),
                      "Élève inscrit dans votre établissement."
                    )
                  }
                  className="w-full rounded-xl bg-orange-500 py-3 font-medium text-white disabled:opacity-40"
                >
                  Inscrire l'élève
                </button>
              </div>
            )}

            {onglet === "envoyees" && t.statut === "en_attente" && (
              <button
                disabled={occupe}
                onClick={() => action(() => sb.rpc("annuler_transfert", { p_id: t.id }), "Demande annulée.")}
                className="w-full rounded-xl border border-slate-300 py-2 text-sm text-slate-700"
              >
                Annuler la demande
              </button>
            )}
          </li>
        ))}
      </ul>
    </main>
  );
}