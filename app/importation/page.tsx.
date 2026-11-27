import * as XLSX from "xlsx";
import type { SupabaseClient } from "@supabase/supabase-js";

export const NB_NOTES = 5;
export const COL_ID = "Ne pas toucher";

// Codes du fichier -> enum type_note de EGS (devoir, composition, interrogation, examen, essai)
export const TYPES: Record<number, { type_note: string; categorie: string; bareme: number; label: string; coefDefaut: number }> = {
  1: { type_note: "interrogation", categorie: "sur10", bareme: 10, label: "Interrogation / 10", coefDefaut: 1 },
  2: { type_note: "interrogation", categorie: "sur20_coef1", bareme: 20, label: "Interrogation / 20", coefDefaut: 1 },
  3: { type_note: "devoir", categorie: "sur20_coef2", bareme: 20, label: "Devoir surveillé", coefDefaut: 2 },
};

export type LigneImport = {
  eleveId: string;
  ligne: number;
  notes: { rang: number; valeur: number; code: number }[];
};

export type ResultatValidation = {
  classeId: string | null;
  matiereId: string | null;
  lignes: LigneImport[];
  erreurs: string[];
};

/* ---------- Étape 1 : générer le modèle ---------- */
export async function genererModele(sb: SupabaseClient, classeId: string, matiereId: string) {
  const [{ data: classe }, { data: matiere }, { data: eleves, error }] = await Promise.all([
    sb.from("classes").select("nom").eq("id", classeId).single(),
    sb.from("matieres").select("nom").eq("id", matiereId).single(),
    sb.from("eleves").select("id, matricule, nom, prenom").eq("classe_id", classeId).order("nom"),
  ]);
  if (error) throw error;
  if (!eleves?.length) throw new Error("Aucun élève dans cette classe.");

  const entetes = ["Matricule", "Nom", "Prenom"];
  for (let i = 1; i <= NB_NOTES; i++) entetes.push(`Note${i}`, `Type${i}`);
  entetes.push(COL_ID);

  const lignes = eleves.map((e) => {
    const l: (string | number)[] = [e.matricule ?? "", e.nom ?? "", e.prenom ?? ""];
    for (let i = 0; i < NB_NOTES * 2; i++) l.push("");
    l.push(`${classeId}|${matiereId}|${e.id}`);
    return l;
  });

  const ws = XLSX.utils.aoa_to_sheet([entetes, ...lignes]);
  ws["!cols"] = entetes.map((h) => ({ wch: h === COL_ID ? 20 : 12 }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Notes");
  const nom = `notes_${classe?.nom ?? "classe"}_${matiere?.nom ?? "matiere"}`.replace(/[^\w-]+/g, "_");
  XLSX.writeFile(wb, `${nom}.xlsx`);
}

/* ---------- Étape 2 : lire et valider le fichier ---------- */
export async function validerFichier(file: File): Promise<ResultatValidation> {
  const wb = XLSX.read(await file.arrayBuffer(), { type: "array" });
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[wb.SheetNames[0]], { defval: "" });

  const res: ResultatValidation = { classeId: null, matiereId: null, lignes: [], erreurs: [] };
  if (!rows.length) {
    res.erreurs.push("Le fichier est vide.");
    return res;
  }

  rows.forEach((row, idx) => {
    const n = idx + 2; // numéro de ligne dans Excel
    const brut = String(row[COL_ID] ?? "").trim();
    const [classeId, matiereId, eleveId] = brut.split("|");
    if (!classeId || !matiereId || !eleveId) {
      res.erreurs.push(`Ligne ${n} : colonne « ${COL_ID} » absente ou modifiée.`);
      return;
    }
    if (res.classeId && (res.classeId !== classeId || res.matiereId !== matiereId)) {
      res.erreurs.push(`Ligne ${n} : classe ou matière différente du reste du fichier.`);
      return;
    }
    res.classeId = classeId;
    res.matiereId = matiereId;

    const notes: LigneImport["notes"] = [];
    for (let i = 1; i <= NB_NOTES; i++) {
      const vNote = String(row[`Note${i}`] ?? "").trim().replace(",", ".");
      const vType = String(row[`Type${i}`] ?? "").trim();
      if (!vNote && !vType) continue; // cellule vide = pas de note
      if (!vNote || !vType) {
        res.erreurs.push(`Ligne ${n}, Note${i} : la note et le type doivent être remplis ensemble.`);
        continue;
      }
      const code = Number(vType);
      const valeur = Number(vNote);
      if (!TYPES[code]) {
        res.erreurs.push(`Ligne ${n}, Type${i} : « ${vType} » invalide (1, 2 ou 3).`);
        continue;
      }
      if (Number.isNaN(valeur) || valeur < 0 || valeur > TYPES[code].bareme) {
        res.erreurs.push(`Ligne ${n}, Note${i} : « ${vNote} » doit être entre 0 et ${TYPES[code].bareme}.`);
        continue;
      }
      notes.push({ rang: i, valeur, code });
    }
    if (notes.length) res.lignes.push({ eleveId, ligne: n, notes });
  });

  if (!res.erreurs.length && !res.lignes.length) res.erreurs.push("Aucune note à importer.");
  return res;
}

/* ---------- Étape 3 : écrire dans Supabase ---------- */
export async function importerNotes(
  sb: SupabaseClient,
  v: ResultatValidation,
  trimestre: number,
  userId: string
): Promise<{ importees: number }> {
  const { classeId, matiereId } = v;
  if (!classeId || !matiereId) throw new Error("Fichier invalide.");

  const { data: classe, error: ec } = await sb
    .from("classes")
    .select("etablissement_id, annee_scolaire")
    .eq("id", classeId)
    .single();
  if (ec || !classe) throw new Error("Classe introuvable ou accès refusé.");
  const annee = classe.annee_scolaire as string;

  // Période clôturée ou notes validées : on bloque
  const { data: cloture } = await sb
    .from("clotures_classes")
    .select("id")
    .eq("classe_id", classeId)
    .eq("trimestre", trimestre)
    .eq("annee_scolaire", annee)
    .maybeSingle();
  if (cloture) throw new Error("Cette période est clôturée pour cette classe.");

  const { data: validation } = await sb
    .from("validations_notes")
    .select("valide")
    .eq("classe_id", classeId)
    .eq("matiere_id", matiereId)
    .eq("trimestre", trimestre)
    .eq("annee_scolaire", annee)
    .maybeSingle();
  if (validation?.valide) throw new Error("Les notes de cette matière sont déjà validées.");

  // Coefficients configurés par l'établissement (baremes_evaluations.poids)
  const { data: baremes } = await sb
    .from("baremes_evaluations")
    .select("type_evaluation, bareme_max, poids")
    .eq("etablissement_id", classe.etablissement_id);
  const coef = (code: number) => {
    const t = TYPES[code];
    const b = baremes?.find((x) => x.type_evaluation === t.type_note && Number(x.bareme_max) === t.bareme);
    return b?.poids != null ? Number(b.poids) : t.coefDefaut;
  };

  // Une évaluation par (type, rang) : « Note1 », « Note2 »...
  const cache = new Map<string, string>();
  const evaluationId = async (code: number, rang: number) => {
    const cle = `${code}-${rang}`;
    if (cache.has(cle)) return cache.get(cle)!;
    const t = TYPES[code];
    const libelle = `${t.label} - Note${rang}`;
    const filtre = {
      classe_id: classeId,
      matiere_id: matiereId,
      trimestre,
      annee_scolaire: annee,
      type_note: t.type_note,
      categorie: t.categorie,
      bareme_max: t.bareme,
      libelle,
    };
    const { data: existante } = await sb.from("evaluations").select("id").match(filtre).maybeSingle();
    let id = existante?.id as string | undefined;
    if (!id) {
      const { data, error } = await sb
        .from("evaluations")
        .insert({ ...filtre, enseignant_id: userId, coefficient: coef(code) })
        .select("id")
        .single();
      if (error) throw error;
      id = data.id as string;
    }
    cache.set(cle, id);
    return id;
  };

  const aInserer: Record<string, unknown>[] = [];
  const parEval = new Map<string, string[]>();
  for (const l of v.lignes) {
    for (const n of l.notes) {
      const evalId = await evaluationId(n.code, n.rang);
      parEval.set(evalId, [...(parEval.get(evalId) ?? []), l.eleveId]);
      aInserer.push({
        eleve_id: l.eleveId,
        matiere_id: matiereId,
        classe_id: classeId,
        enseignant_id: userId,
        type: TYPES[n.code].type_note,
        valeur: n.valeur,
        coefficient: coef(n.code),
        trimestre,
        annee_scolaire: annee,
        bareme_max: TYPES[n.code].bareme,
        evaluation_id: evalId,
      });
    }
  }

  // Ré-import = remplacement des notes de ces élèves pour ces évaluations
  for (const [evalId, eleves] of parEval) {
    const { error } = await sb.from("notes").delete().eq("evaluation_id", evalId).in("eleve_id", eleves);
    if (error) throw error;
  }
  const { error } = await sb.from("notes").insert(aInserer);
  if (error) throw error;

  return { importees: aInserer.length };
}
