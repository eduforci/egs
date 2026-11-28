"use client";

import { useEffect, useMemo, useState } from "react";
import { createBrowserClient } from "@supabase/ssr";
import * as XLSX from "xlsx";
import { useEspace } from "@/lib/use-espace";
import { repartir, sexeDe, type ClasseRepartie, type EleveAttente } from "@/lib/repartition";

type Classe = {
  id: string;
  nom: string;
  niveau: string | null;
  serie: string | null;
  cycle: string | null;
  type_enseignement: string | null;
};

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

  const { classeVisible } = useEspace();
  const [etab, setEtab] = useState<string | null>(null);
  const [classes, setClasses] = useState<Classe[]>([]);
  const [attente, setAttente] = useState<EleveAttente[]>([]);
  const [niveau, setNiveau] = useState("");
  const [serie, setSerie] = useState<string | null>(null); // "" = sans série
  const [matricules, setMatricules] = useState<Set<string> | null>(null);
  const [nomFichier, setNomFichier] = useState("");
  const [apercu, setApercu] = useState<ClasseRepartie[] | null>(null);
  const [introuvables, setIntrouvables] = useState<string[]>([]);
  const [message, setMessage] = useState<{ ok: boolean; texte: string } | null>(null);
  const [occupe, setOccupe] = useState(false);

  async function charger() {
    const { data: auth } = await sb.auth.getUser();
    if (!auth.user) return;
    const { data: me } = await sb.from("profiles").select("etablissement_id").eq("id", auth.user.id).single();
    if (!me?.etablissement_id) return;
    setEtab(me.etablissement_id);

    const { data: e } = await sb
      .from("etablissements")
      .select("annee_scolaire_active")
      .eq("id", me.etablissement_id)
      .single();

    const { data: cl } = await sb
      .from("classes")
      .select("id, nom, niveau, serie, cycle, type_enseignement")
      .eq("etablissement_id", me.etablissement_id)
      .eq("annee_scolaire", e?.annee_scolaire_active ?? "")
      .order("nom");
    setClasses((cl as Classe[]) ?? []);

    // Élèves en attente = élèves sans classe
    const liste = await toutLire<EleveAttente>((a, b) =>
      sb
        .from("eleves")
        .select("id, nom, prenom, matricule, sexe")
        .eq("etablissement_id", me.etablissement_id)
        .is("classe_id", null)
        .order("id")
        .range(a, b)
    );
    setAttente(liste);
  }

  useEffect(() => {
    charger().catch((e) => setMessage({ ok: false, texte: e.message }));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const niveaux = useMemo(
    () =>
      Array.from(
        new Set(
          classes
            .filter((c) => classeVisible(c.cycle, c.type_enseignement, c.niveau ?? ""))
            .map((c) => c.niveau)
            .filter(Boolean) as string[]
        )
      ).sort(),
    [classes, classeVisible]
  );
  const series = useMemo(
    () => Array.from(new Set(classes.filter((c) => c.niveau === niveau).map((c) => c.serie ?? ""))),
    [classes, niveau]
  );
  const classesCible = useMemo(
    () => classes.filter((c) => c.niveau === niveau && (c.serie ?? "") === (serie ?? "")),
    [classes, niveau, serie]
  );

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

  async function calculer() {
    setMessage(null);
    let eleves = attente;
    let absents: string[] = [];
    if (matricules) {
      const connus = new Set(attente.map((e) => normaliser(e.matricule)));
      absents = Array.from(matricules).filter((m) => !connus.has(m));
      eleves = attente.filter((e) => matricules.has(normaliser(e.matricule)));
    }
    setIntrouvables(absents);
    if (!eleves.length) return setMessage({ ok: false, texte: "Aucun élève en attente à répartir." });

    // Effectifs actuels de chaque classe (pour équilibrer avec les élèves déjà inscrits)
    const ids = classesCible.map((c) => c.id);
    const deja = await toutLire<{ classe_id: string; sexe: string | null }>((a, b) =>
      sb.from("eleves").select("classe_id, sexe").in("classe_id", ids).order("id").range(a, b)
    );
    const cibles = classesCible.map((c) => {
      const dedans = deja.filter((d) => d.classe_id === c.id);
      return {
        id: c.id,
        nom: c.nom,
        f: dedans.filter((d) => sexeDe(d.sexe) === "F").length,
        m: dedans.filter((d) => sexeDe(d.sexe) === "M").length,
      };
    });
    setApercu(repartir(eleves, cibles));
  }

  async function confirmer() {
    if (!apercu) return;
    setOccupe(true);
    setMessage(null);
    const affectations = apercu.flatMap((c) => c.ajouts.map((e) => ({ eleve_id: e.id, classe_id: c.id })));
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

  const champ = "w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-base";
  const nbConcernes = matricules ? attente.filter((e) => matricules.has(normaliser(e.matricule))).length : attente.length;

  return (
    <section className="space-y-4 rounded-2xl bg-white p-5 shadow-sm">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">Répartition automatique</h2>
        <p className="text-sm text-slate-600">
          {attente.length} élève(s) en attente (sans classe). Répartition série par série : effectifs égaux et équilibre garçons/filles.
        </p>
      </div>

      <select
        className={champ}
        value={niveau}
        onChange={(e) => {
          setNiveau(e.target.value);
          setSerie(null);
          setApercu(null);
        }}
      >
        <option value="">Niveau</option>
        {niveaux.map((n) => (
          <option key={n} value={n}>{n}</option>
        ))}
      </select>

      {niveau && (
        <select
          className={champ}
          value={serie ?? "__aucune"}
          onChange={(e) => {
            setSerie(e.target.value === "__aucune" ? null : e.target.value);
            setApercu(null);
          }}
        >
          <option value="__aucune" disabled>Série</option>
          {series.map((s) => (
            <option key={s} value={s}>{s || "Sans série"}</option>
          ))}
        </select>
      )}

      {serie !== null && (
        <>
          <p className="text-sm text-slate-600">
            {classesCible.length} classe(s) : {classesCible.map((c) => c.nom).join(", ")}
          </p>
          <label className="flex min-h-20 cursor-pointer items-center justify-center rounded-xl border-2 border-dashed border-slate-400 p-3 text-center text-sm text-slate-600">
            {nomFichier || "Facultatif : fichier Excel avec une colonne « Matricule » pour ne répartir que ces élèves"}
            <input type="file" accept=".csv,.xls,.xlsx" className="hidden" onChange={(e) => onFichier(e.target.files?.[0] ?? null)} />
          </label>
          <p className="text-xs text-slate-500">
            Sans fichier, tous les élèves en attente ({nbConcernes}) sont répartis dans cette série.
          </p>
          <button
            onClick={calculer}
            disabled={!classesCible.length || !nbConcernes}
            className="w-full rounded-xl bg-slate-900 px-4 py-3 font-medium text-white disabled:opacity-40"
          >
            Calculer la répartition
          </button>
        </>
      )}

      {introuvables.length > 0 && (
        <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">
          {introuvables.length} matricule(s) du fichier ignorés (inconnus ou déjà dans une classe) : {introuvables.slice(0, 5).join(", ")}
          {introuvables.length > 5 ? "…" : ""}
        </p>
      )}

      {apercu && (
        <div className="space-y-3">
          <h3 className="font-semibold text-slate-900">Aperçu, classe par classe</h3>
          {apercu.map((c) => {
            const f = c.ajouts.filter((e) => sexeDe(e.sexe) === "F").length;
            const m = c.ajouts.length - f;
            return (
              <details key={c.id} className="rounded-xl bg-slate-50 p-3">
                <summary className="cursor-pointer">
                  <span className="font-medium text-slate-900">{c.nom}</span>
                  <span className="text-sm text-slate-600">
                    {" "}: +{c.ajouts.length} ({f} filles, {m} garçons) → {c.f + c.m} élèves au total
                  </span>
                </summary>
                <ul className="mt-2 space-y-1 text-sm text-slate-700">
                  {c.ajouts.map((e) => (
                    <li key={e.id}>
                      {e.nom} {e.prenom} ({sexeDe(e.sexe)})
                    </li>
                  ))}
                </ul>
              </details>
            );
          })}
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
