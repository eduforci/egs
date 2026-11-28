"use client";

import { useEffect, useMemo, useState } from "react";
import { createBrowserClient } from "@supabase/ssr";
import * as XLSX from "xlsx";
import { repartir, sexeDe, type ClasseRepartie, type EleveAttente } from "@/lib/repartition";

type Classe = { id: string; nom: string; niveau: string | null; serie: string | null };
type Attente = EleveAttente & { niveau_attente: string | null; serie_attente: string | null };
type Groupe = { niveau: string; serie: string; classes: ClasseRepartie[] };

// Lit toutes les lignes, 1000 par 1000 (limite de Supabase)
async function toutLire<T>(
  lire: (de: number, a: number) => PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>
): Promise<T[]> {
  const sortie: T[] = [];
  for (let i = 0; ; i += 1000) {
    const { data, error } = await lire(i, i + 999);
    if (error) throw new Error(error.message);
    sortie.push(...((data ?? []) as T[]));
    if (!data || data.length < 1000) break;
  }
  return sortie;
}

const normaliser = (s: unknown) => String(s ?? "").trim().toUpperCase();

export default function RepartitionAutomatique() {
  const sb = useMemo(
    () =>
      createBrowserClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
      ),
    []
  );

  const [classes, setClasses] = useState<Classe[]>([]);
  const [attente, setAttente] = useState<Attente[]>([]);
  const [matricules, setMatricules] = useState<Set<string> | null>(null);
  const [nomFichier, setNomFichier] = useState("");
  const [apercu, setApercu] = useState<Groupe[] | null>(null);
  const [avertissements, setAvertissements] = useState<string[]>([]);
  const [message, setMessage] = useState<{ ok: boolean; texte: string } | null>(null);
  const [occupe, setOccupe] = useState(false);

  async function charger() {
    const { data: auth } = await sb.auth.getUser();
    if (!auth.user) return;
    const { data: me } = await sb.from("profiles").select("etablissement_id").eq("id", auth.user.id).single();
    if (!me?.etablissement_id) return;

    const { data: e } = await sb
      .from("etablissements")
      .select("annee_scolaire_active")
      .eq("id", me.etablissement_id)
      .single();

    const { data: cl } = await sb
      .from("classes")
      .select("id, nom, niveau, serie")
      .eq("etablissement_id", me.etablissement_id)
      .eq("annee_scolaire", e?.annee_scolaire_active ?? "")
      .order("nom");
    setClasses((cl as Classe[]) ?? []);

    // Élèves en attente = élèves sans classe
    const liste = await toutLire<Attente>((a, b) =>
      sb
        .from("eleves")
        .select("id, nom, prenom, matricule, sexe, niveau_attente, serie_attente")
        .eq("etablissement_id", me.etablissement_id)
        .is("classe_id", null)
        .order("id")
        .range(a, b)
    );
    setAttente(liste);
  }

  useEffect(() => {
    charger().catch((err) => setMessage({ ok: false, texte: err.message }));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function onFichier(f: File | null) {
    setApercu(null);
    setMatricules(null);
    setNomFichier("");
    if (!f) return;
    const wb = XLSX.read(await f.arrayBuffer(), { type: "array" });
    const lignes = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[wb.SheetNames[0]], { defval: "" });
    const cle = Object.keys(lignes[0] ?? {}).find((k) => normaliser(k).replace(/[^A-Z]/g, "") === "MATRICULE");
    if (!cle) return setMessage({ ok: false, texte: "Colonne « Matricule » introuvable dans le fichier." });
    setMessage(null);
    setNomFichier(f.name);
    setMatricules(new Set(lignes.map((l) => normaliser(l[cle])).filter(Boolean)));
  }

  const concernes = matricules
    ? attente.filter((e) => matricules.has(normaliser(e.matricule)))
    : attente;

  async function calculer() {
    setMessage(null);
    const alertes: string[] = [];

    // Élèves sans niveau : impossibles à placer automatiquement
    const sansNiveau = concernes.filter((e) => !e.niveau_attente);
    if (sansNiveau.length)
      alertes.push(
        `${sansNiveau.length} élève(s) sans niveau ne peuvent pas être placés : ${sansNiveau
          .slice(0, 5)
          .map((e) => `${e.nom} ${e.prenom}`)
          .join(", ")}${sansNiveau.length > 5 ? "…" : ""}. Modifiez-les ou recréez-les avec un niveau.`
      );

    // Un groupe par niveau + série
    const groupes = new Map<string, { niveau: string; serie: string; eleves: Attente[] }>();
    for (const e of concernes.filter((x) => x.niveau_attente)) {
      const serie = e.serie_attente ?? "";
      const cle = `${e.niveau_attente}||${serie}`;
      if (!groupes.has(cle)) groupes.set(cle, { niveau: e.niveau_attente!, serie, eleves: [] });
      groupes.get(cle)!.eleves.push(e);
    }

    // Effectifs actuels des classes concernées
    const idsClasses = classes
      .filter((c) => Array.from(groupes.values()).some((g) => g.niveau === c.niveau && g.serie === (c.serie ?? "")))
      .map((c) => c.id);
    const deja = idsClasses.length
      ? await toutLire<{ classe_id: string; sexe: string | null }>((a, b) =>
          sb.from("eleves").select("classe_id, sexe").in("classe_id", idsClasses).order("id").range(a, b)
        )
      : [];

    const resultat: Groupe[] = [];
    for (const g of groupes.values()) {
      const cibles = classes
        .filter((c) => c.niveau === g.niveau && (c.serie ?? "") === g.serie)
        .map((c) => {
          const dedans = deja.filter((d) => d.classe_id === c.id);
          return {
            id: c.id,
            nom: c.nom,
            f: dedans.filter((d) => sexeDe(d.sexe) === "F").length,
            m: dedans.filter((d) => sexeDe(d.sexe) === "M").length,
          };
        });
      const libelle = `${g.niveau}${g.serie ? ` (${g.serie})` : ""}`;
      if (!cibles.length) {
        alertes.push(`Aucune classe pour ${libelle} : ${g.eleves.length} élève(s) non placés.`);
        continue;
      }
      resultat.push({ niveau: g.niveau, serie: g.serie, classes: repartir(g.eleves, cibles) });
    }

    setAvertissements(alertes);
    setApercu(resultat);
    if (!resultat.length && !alertes.length) setMessage({ ok: false, texte: "Aucun élève en attente à répartir." });
  }

  async function confirmer() {
    if (!apercu) return;
    setOccupe(true);
    setMessage(null);
    const affectations = apercu.flatMap((g) =>
      g.classes.flatMap((c) => c.ajouts.map((e) => ({ eleve_id: e.id, classe_id: c.id })))
    );
    let total = 0;
    for (let i = 0; i < affectations.length; i += 500) {
      const { data, error } = await sb.rpc("appliquer_repartition", { p_affectations: affectations.slice(i, i + 500) });
      if (error) {
        setOccupe(false);
        return setMessage({ ok: false, texte: error.message });
      }
      total += Number(data ?? 0);
    }
    setOccupe(false);
    setApercu(null);
    setMatricules(null);
    setNomFichier("");
    setMessage({ ok: true, texte: `${total} élèves répartis.` });
    await charger();
  }

  return (
    <section className="space-y-4 rounded-2xl bg-white p-5 shadow-sm">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">Répartition automatique</h2>
        <p className="text-sm text-slate-600">
          {attente.length} élève(s) en attente. Chacun est placé dans une classe de son niveau et de sa série,
          avec des effectifs égaux et un équilibre garçons/filles.
        </p>
      </div>

      <label className="flex min-h-16 cursor-pointer items-center justify-center rounded-xl border-2 border-dashed border-slate-400 p-3 text-center text-sm text-slate-600">
        {nomFichier || "Facultatif : fichier Excel avec une colonne « Matricule » pour ne répartir que ces élèves"}
        <input type="file" accept=".csv,.xls,.xlsx" className="hidden" onChange={(e) => onFichier(e.target.files?.[0] ?? null)} />
      </label>

      <button
        onClick={calculer}
        disabled={!concernes.length}
        className="w-full rounded-xl bg-slate-900 px-4 py-3 font-medium text-white disabled:opacity-40"
      >
        Calculer la répartition ({concernes.length})
      </button>

      {avertissements.map((a, i) => (
        <p key={i} className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">{a}</p>
      ))}

      {apercu && apercu.length > 0 && (
        <div className="space-y-4">
          {apercu.map((g) => (
            <div key={`${g.niveau}-${g.serie}`} className="space-y-2">
              <h3 className="font-semibold text-slate-900">
                {g.niveau}{g.serie ? ` · ${g.serie}` : ""}
              </h3>
              {g.classes.map((c) => {
                const f = c.ajouts.filter((e) => sexeDe(e.sexe) === "F").length;
                const m = c.ajouts.length - f;
                return (
                  <details key={c.id} className="rounded-xl bg-slate-50 p-3">
                    <summary className="cursor-pointer">
                      <span className="font-medium text-slate-900">{c.nom}</span>
                      <span className="text-sm text-slate-600">
                        {" "}: +{c.ajouts.length} ({f} filles, {m} garçons) → {c.f + c.m} élèves
                      </span>
                    </summary>
                    <ul className="mt-2 space-y-1 text-sm text-slate-700">
                      {c.ajouts.map((e) => (
                        <li key={e.id}>{e.nom} {e.prenom} ({sexeDe(e.sexe)})</li>
                      ))}
                    </ul>
                  </details>
                );
              })}
            </div>
          ))}
          <button
            onClick={confirmer}
            disabled={occupe}
            className="w-full rounded-xl bg-orange-500 px-4 py-3 font-medium text-white disabled:opacity-40"
          >
            Confirmer la répartition
          </button>
        </div>
      )}

      {message && (
        <p className={`rounded-xl p-3 text-sm ${message.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-800"}`}>
          {message.texte}
        </p>
      )}
    </section>
  );
}
