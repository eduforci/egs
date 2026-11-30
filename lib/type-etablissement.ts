// Déduit le type d'enseignement d'un établissement à partir de ses réglages
// (espaces actifs, formule du secondaire, formule du supérieur, cycles).
// Utilisé dans l'espace super admin pour distinguer groupe scolaire, collège, lycée,
// université, grande école...

export type TypeEtabInfo = {
  label: string; // ex. « Collège et lycée »
  detail: string | null; // ex. « Maternelle · Primaire · Secondaire »
  categorie: 'groupe' | 'maternelle' | 'primaire' | 'secondaire' | 'superieur' | 'inconnu';
};

export type EtabTypeChamps = {
  espaces_actifs?: string[] | null;
  cycles_actifs?: string[] | null;
  formule_secondaire?: string | null;
  formule_superieur?: string | null;
  type_etablissement?: string | null;
};

const NOM_ESPACE: Record<string, string> = {
  maternelle: 'Maternelle',
  primaire: 'Primaire',
  secondaire: 'Secondaire',
  superieur: 'Supérieur',
};
const ORDRE = ['maternelle', 'primaire', 'secondaire', 'superieur'];

// Anciennes écoles : pas d'espaces enregistrés, on se rabat sur type_etablissement
function espacesDepuisAncienType(t: string | null | undefined): string[] {
  switch (t) {
    case 'maternelle': return ['maternelle'];
    case 'primaire': return ['primaire'];
    case 'college':
    case 'lycee':
    case 'college_lycee': return ['secondaire'];
    case 'grande_ecole': return ['superieur'];
    default: return [];
  }
}

function labelSecondaire(e: EtabTypeChamps): string {
  switch (e.formule_secondaire) {
    case 'college': return 'Collège';
    case 'college_lycee': return 'Collège et lycée';
    case 'college_lycee_tp': return 'Collège et lycée (général, technique, professionnel)';
    case 'technique_professionnel': return 'Lycée technique et professionnel';
  }
  const cycles = e.cycles_actifs?.length
    ? e.cycles_actifs
    : e.type_etablissement === 'college' ? ['college']
    : e.type_etablissement === 'lycee' ? ['lycee']
    : e.type_etablissement === 'college_lycee' ? ['college', 'lycee']
    : [];
  const college = cycles.includes('college');
  const lycee = cycles.includes('lycee');
  if (college && lycee) return 'Collège et lycée';
  if (college) return 'Collège';
  if (lycee) return 'Lycée';
  return 'Secondaire';
}

export function typeEtablissement(e: EtabTypeChamps): TypeEtabInfo {
  let espaces = (e.espaces_actifs ?? []).filter((x) => ORDRE.includes(x));
  if (espaces.length === 0) espaces = espacesDepuisAncienType(e.type_etablissement);
  espaces = ORDRE.filter((x) => espaces.includes(x));

  if (espaces.length === 0) return { label: 'Non renseigné', detail: null, categorie: 'inconnu' };

  if (espaces.length > 1) {
    return {
      label: 'Groupe scolaire',
      detail: espaces.map((x) => NOM_ESPACE[x]).join(' · '),
      categorie: 'groupe',
    };
  }

  const unique = espaces[0];
  if (unique === 'maternelle') return { label: 'Maternelle', detail: null, categorie: 'maternelle' };
  if (unique === 'primaire') return { label: 'Primaire', detail: null, categorie: 'primaire' };
  if (unique === 'secondaire') return { label: labelSecondaire(e), detail: null, categorie: 'secondaire' };
  const sup =
    e.formule_superieur === 'grande_ecole' ? 'Grande école'
    : e.formule_superieur === 'universite_lmd' ? 'Université'
    : 'Enseignement supérieur';
  return { label: sup, detail: null, categorie: 'superieur' };
}
