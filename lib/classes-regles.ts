// Règles de création des classes :
//  - Lycée général, SÉRIES autorisées :
//      Seconde : A, C
//      Première et Terminale : A1, A2, C, D
//    Le reste (chiffre ou lettre qui suit) est la DIVISION, il reste dans le NOM de la classe :
//      « Première A1 B », « Première A1 2 », « Terminale D2 », « Seconde C1 »...
//    Pour la série A en Première et Terminale, le chiffre fait partie de la série : A1 ou A2.
//  - Collège : le niveau est toujours « 6ème », « 5ème », « 4ème » ou « 3ème »,
//    même si on écrit « 6e », « 4e 2 » ou « 6e A ».
//  - Une classe de même nom et de même niveau ne peut pas être recréée.

export type ClasseExistante = { nom: string; niveau: string; serie: string | null };

const SERIES_PAR_NIVEAU: Record<string, string[]> = {
  seconde: ["A", "C"],
  premiere: ["A1", "A2", "C", "D"],
  terminale: ["A1", "A2", "C", "D"],
};

const LIBELLES: Record<string, string> = {
  seconde: "Seconde",
  premiere: "Première",
  terminale: "Terminale",
};

const COLLEGE: Record<string, string> = { "6": "6ème", "5": "5ème", "4": "4ème", "3": "3ème" };
const MOTS_COLLEGE: Record<string, string> = { sixieme: "6", cinquieme: "5", quatrieme: "4", troisieme: "3" };

const ALIAS: Record<string, string> = {
  seconde: "seconde", "2nde": "seconde", "2nd": "seconde", "2de": "seconde",
  premiere: "premiere", "1ere": "premiere", "1re": "premiere",
  terminale: "terminale", tle: "terminale",
};

const sansAccent = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

type Analyse = { base: string | null; lettre: string | null; chiffre: string | null; college: string | null };

// « Seconde A1 » -> lycée, lettre A ; « 4e 2 » -> collège 4 ; « CP1 » -> rien
function analyserNiveau(niveau: string): Analyse {
  const t = sansAccent(niveau);

  // « Première A1 B » : niveau, lettre de série, chiffre, puis la division éventuelle
  const l = t.match(/^(seconde|2nde|2nd|2de|premiere|1ere|1re|terminale|tle)\s*([a-z])?\s*(\d+)?(?:\s*[a-z0-9]+)?$/);
  if (l) return { base: ALIAS[l[1]], lettre: l[2] ? l[2].toUpperCase() : null, chiffre: l[3] ?? null, college: null };

  const c = t.match(/^([3-6])\s*(?:e|eme|ieme)?(?:\s*[a-z0-9]*)?$/);
  if (c) return { base: null, lettre: null, chiffre: null, college: c[1] };

  const m = t.match(/^(sixieme|cinquieme|quatrieme|troisieme)(?:\s*[a-z0-9]*)?$/);
  if (m) return { base: null, lettre: null, chiffre: null, college: MOTS_COLLEGE[m[1]] };

  return { base: null, lettre: null, chiffre: null, college: null };
}

function niveauCanonique(brut: string, a: Analyse): string {
  if (a.base) return LIBELLES[a.base];
  if (a.college) return COLLEGE[a.college];
  return brut.trim();
}

export function validerNouvelleClasse(
  saisie: { nom: string; niveau: string; serie: string; typeEnseignement: string },
  existantes: ClasseExistante[]
): { niveau: string; serie: string | null; erreur: string | null } {
  const niveauBrut = saisie.niveau.trim();
  let serie = saisie.serie.trim();
  const a = analyserNiveau(niveauBrut);
  const niveau = niveauCanonique(niveauBrut, a);

  if (a.base) {
    if (saisie.typeEnseignement === "general") {
      const permises = SERIES_PAR_NIVEAU[a.base];
      const liste = permises.join(", ");

      // Lettre et chiffre de la série : d'abord le champ « série », sinon le niveau tapé (« Première A1 »)
      const champ = serie.match(/^([A-Za-z])\s*(\d*)$/);
      if (serie && !champ) {
        return { niveau, serie, erreur: `${niveau} : séries autorisées ${liste} (pas « ${serie} »).` };
      }
      const lettreChamp = champ ? champ[1].toUpperCase() : null;
      if (lettreChamp && a.lettre && lettreChamp !== a.lettre) {
        return { niveau, serie, erreur: `Le niveau « ${niveauBrut} » et la série « ${serie} » ne correspondent pas.` };
      }
      const lettre = lettreChamp ?? a.lettre;
      const chiffre = champ ? champ[2] : a.chiffre ?? "";
      if (!lettre) return { niveau, serie: null, erreur: `${niveau} : choisissez la série (${liste}).` };

      let finale: string;
      if (a.base === "seconde") {
        finale = lettre; // le chiffre éventuel est la division (« Seconde C1 »)
      } else if (lettre === "A") {
        // En Première et Terminale, A1 et A2 sont deux séries différentes
        if (chiffre !== "1" && chiffre !== "2") {
          return { niveau, serie: null, erreur: `${niveau} : choisissez la série A1 ou A2.` };
        }
        finale = `A${chiffre}`;
      } else {
        finale = lettre; // C, D (le chiffre éventuel est la division : « Terminale D2 »)
      }
      if (!permises.includes(finale)) {
        return { niveau, serie: finale, erreur: `${niveau} : séries autorisées ${liste} (pas « ${finale} »).` };
      }
      serie = finale;
    } else {
      serie = (serie || (a.lettre ? a.lettre + (a.chiffre ?? "") : "")).toUpperCase();
    }
  }

  const serieFinale = serie || null;

  // Doublon : même nom et même niveau (« Seconde A1 » et « Seconde A2 » restent deux classes différentes)
  const nomNorm = sansAccent(saisie.nom);
  const doublon = existantes.some(
    (c) => sansAccent(c.nom) === nomNorm && sansAccent(niveauCanonique(c.niveau, analyserNiveau(c.niveau))) === sansAccent(niveau)
  );
  if (doublon) {
    return { niveau, serie: serieFinale, erreur: `La classe « ${saisie.nom.trim()} » existe déjà en ${niveau}.` };
  }

  return { niveau, serie: serieFinale, erreur: null };
}
