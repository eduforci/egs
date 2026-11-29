// Règles de création des classes (lycée général) :
//  - le niveau s'écrit « Seconde », « Première » ou « Terminale » (jamais « Seconde A »)
//  - la série est dans sa propre colonne : Seconde A, C / Première et Terminale A, C, D
//  - une classe identique (même nom, niveau et série) ne peut pas être recréée

export type ClasseExistante = { nom: string; niveau: string; serie: string | null };

const SERIES_PAR_NIVEAU: Record<string, string[]> = {
  seconde: ["A", "C"],
  premiere: ["A", "C", "D"],
  terminale: ["A", "C", "D"],
};

const LIBELLES: Record<string, string> = {
  seconde: "Seconde",
  premiere: "Première",
  terminale: "Terminale",
};

const sansAccent = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

const ALIAS: Record<string, string> = {
  seconde: "seconde", "2nde": "seconde", "2nd": "seconde", "2de": "seconde",
  premiere: "premiere", "1ere": "premiere", "1re": "premiere",
  terminale: "terminale", tle: "terminale",
};

// « Seconde A » -> { base: "seconde", lettre: "A" } ; « 6ème » -> { base: null }
function analyserNiveau(niveau: string): { base: string | null; lettre: string | null } {
  const m = sansAccent(niveau).match(/^(seconde|2nde|2nd|2de|premiere|1ere|1re|terminale|tle)\s*([a-z]\d?)?$/);
  if (!m) return { base: null, lettre: null };
  return { base: ALIAS[m[1]], lettre: m[2] ? m[2].toUpperCase() : null };
}

export function validerNouvelleClasse(
  saisie: { nom: string; niveau: string; serie: string; typeEnseignement: string },
  existantes: ClasseExistante[]
): { niveau: string; serie: string | null; erreur: string | null } {
  const niveauBrut = saisie.niveau.trim();
  let serie = saisie.serie.trim().toUpperCase();
  const { base, lettre } = analyserNiveau(niveauBrut);

  let niveau = niveauBrut;
  if (base) {
    niveau = LIBELLES[base];
    if (lettre) {
      if (serie && serie !== lettre) {
        return { niveau, serie, erreur: `Le niveau « ${niveauBrut} » et la série « ${serie} » ne correspondent pas.` };
      }
      serie = lettre;
    }
    if (saisie.typeEnseignement === "general") {
      const permises = SERIES_PAR_NIVEAU[base];
      if (!serie) return { niveau, serie: null, erreur: `${niveau} : choisissez la série (${permises.join(", ")}).` };
      if (!permises.includes(serie)) {
        return { niveau, serie, erreur: `${niveau} : séries autorisées ${permises.join(", ")} (pas « ${serie} »).` };
      }
    }
  }

  const serieFinale = serie || null;

  // Doublon : même nom, même niveau, même série
  const nomNorm = sansAccent(saisie.nom);
  const doublon = existantes.some((c) => {
    const a = analyserNiveau(c.niveau);
    const niveauC = a.base ? LIBELLES[a.base] : c.niveau.trim();
    const serieC = (c.serie ?? a.lettre ?? "").toUpperCase();
    return (
      sansAccent(c.nom) === nomNorm &&
      sansAccent(niveauC) === sansAccent(niveau) &&
      serieC === (serieFinale ?? "")
    );
  });
  if (doublon) {
    return {
      niveau,
      serie: serieFinale,
      erreur: `La classe « ${saisie.nom.trim()} » existe déjà (${niveau}${serieFinale ? `, série ${serieFinale}` : ""}).`,
    };
  }

  return { niveau, serie: serieFinale, erreur: null };
}
