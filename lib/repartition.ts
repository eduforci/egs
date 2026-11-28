export type EleveAttente = {
  id: string;
  nom: string | null;
  prenom: string | null;
  matricule: string | null;
  sexe: string | null;
};

export type ClasseCible = {
  id: string;
  nom: string;
  f: number; // filles déjà dans la classe
  m: number; // garçons déjà dans la classe
};

export type ClasseRepartie = ClasseCible & { ajouts: EleveAttente[] };

export const sexeDe = (s: string | null): "F" | "M" =>
  String(s ?? "").trim().toUpperCase().startsWith("F") ? "F" : "M";

/**
 * Répartit les élèves dans les classes d'une même série :
 * 1. on remplit toujours la classe la moins nombreuse (effectifs égaux, à 1 près) ;
 * 2. à effectif égal, on choisit la classe qui a le moins d'élèves du même sexe (équilibre garçons/filles).
 * Le résultat est identique à chaque calcul (tri alphabétique).
 */
export function repartir(eleves: EleveAttente[], classes: ClasseCible[]): ClasseRepartie[] {
  const etat: ClasseRepartie[] = classes.map((c) => ({ ...c, ajouts: [] }));
  if (!etat.length) return etat;

  const tri = [...eleves].sort((a, b) =>
    `${a.nom ?? ""} ${a.prenom ?? ""}`.localeCompare(`${b.nom ?? ""} ${b.prenom ?? ""}`, "fr")
  );

  for (const groupe of ["F", "M"] as const) {
    for (const e of tri.filter((x) => sexeDe(x.sexe) === groupe)) {
      let cible = etat[0];
      for (const c of etat) {
        const totalC = c.f + c.m;
        const totalB = cible.f + cible.m;
        const memeC = groupe === "F" ? c.f : c.m;
        const memeB = groupe === "F" ? cible.f : cible.m;
        if (totalC < totalB || (totalC === totalB && memeC < memeB)) cible = c;
      }
      cible.ajouts.push(e);
      if (groupe === "F") cible.f++;
      else cible.m++;
    }
  }
  return etat;
}
