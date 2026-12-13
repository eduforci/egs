// Emploi du temps de l'enseignement supérieur : par filière (parcours) et par semestre.
// Fonctions pures : détection des conflits, mise en grille, volumes horaires.

import { enMinutes, heuresDePeriode } from '@/lib/planning';

export const JOURS_EDT: { n: number; label: string }[] = [
  { n: 1, label: 'Lundi' }, { n: 2, label: 'Mardi' }, { n: 3, label: 'Mercredi' }, { n: 4, label: 'Jeudi' },
  { n: 5, label: 'Vendredi' }, { n: 6, label: 'Samedi' }, { n: 7, label: 'Dimanche' },
];

export const CRENEAUX_USUELS: [string, string][] = [['08:00', '10:00'], ['10:00', '12:00'], ['14:00', '16:00'], ['16:00', '18:00']];

export type Creneau = {
  id: string;
  parcours_id: string;
  annee_scolaire: string;
  semestre: number;
  jour: number;
  heure_debut: string;
  heure_fin: string;
  ec_id: string | null;
  intitule: string;
  enseignant_id: string | null;
  enseignant_nom: string | null;
  salle: string | null;
};

export const hhmm = (h: string): string => String(h).slice(0, 5);
export const valideHeure = (h: unknown): boolean => /^([01]\d|2[0-3]):[0-5]\d$/.test(String(h ?? ''));
const norm = (s: string | null | undefined): string => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

export function chevauche(a: { heure_debut: string; heure_fin: string }, b: { heure_debut: string; heure_fin: string }): boolean {
  return enMinutes(a.heure_debut) < enMinutes(b.heure_fin) && enMinutes(b.heure_debut) < enMinutes(a.heure_fin);
}

const memeEnseignant = (a: Pick<Creneau, 'enseignant_id' | 'enseignant_nom'>, b: Pick<Creneau, 'enseignant_id' | 'enseignant_nom'>): boolean => {
  if (a.enseignant_id && b.enseignant_id) return a.enseignant_id === b.enseignant_id;
  if (a.enseignant_id || b.enseignant_id) return false;
  return !!norm(a.enseignant_nom) && norm(a.enseignant_nom) === norm(b.enseignant_nom);
};

export type NouveauCreneau = Omit<Creneau, 'id'> & { id?: string };

// Conflits d'un créneau avec ceux déjà enregistrés (même année, même semestre, même jour).
// - bloquant : la même filière aurait deux cours en même temps ;
// - avertissement : enseignant ou salle déjà pris par une autre filière
//   (sauf cours commun : même enseignant, même salle, même matière).
export function analyserConflits(nv: NouveauCreneau, existants: Creneau[], nomsParcours: Map<string, string>): { bloquants: string[]; avertissements: string[] } {
  const bloquants: string[] = [];
  const avertissements: string[] = [];
  for (const e of existants) {
    if (e.id === nv.id) continue;
    if (e.annee_scolaire !== nv.annee_scolaire || e.semestre !== nv.semestre || e.jour !== nv.jour) continue;
    if (!chevauche(e, nv)) continue;
    const plage = `de ${hhmm(e.heure_debut)} à ${hhmm(e.heure_fin)}`;
    if (e.parcours_id === nv.parcours_id) {
      bloquants.push(`Cette filière a déjà « ${e.intitule} » ${plage}.`);
      continue;
    }
    const autre = nomsParcours.get(e.parcours_id) ?? 'une autre filière';
    const coursCommun = memeEnseignant(e, nv) && !!norm(e.salle) && norm(e.salle) === norm(nv.salle) && norm(e.intitule) === norm(nv.intitule);
    if (coursCommun) continue;
    if ((nv.enseignant_id || norm(nv.enseignant_nom)) && memeEnseignant(e, nv))
      avertissements.push(`L'enseignant a déjà cours avec ${autre} (« ${e.intitule} ») ${plage}.`);
    if (norm(nv.salle) && norm(e.salle) === norm(nv.salle))
      avertissements.push(`La salle « ${nv.salle} » est déjà occupée par ${autre} (« ${e.intitule} ») ${plage}.`);
  }
  return { bloquants, avertissements };
}

export type LigneGrille = { debut: string; fin: string; cases: Record<number, Creneau[]> };

// Grille : une ligne par plage horaire utilisée, une colonne par jour (lundi à vendredi toujours, samedi et dimanche si utilisés).
export function construireGrille(creneaux: Creneau[]): { jours: number[]; lignes: LigneGrille[] } {
  const jours = new Set<number>([1, 2, 3, 4, 5]);
  const parPlage = new Map<string, LigneGrille>();
  for (const c of creneaux) {
    jours.add(c.jour);
    const cle = `${hhmm(c.heure_debut)}-${hhmm(c.heure_fin)}`;
    const l = parPlage.get(cle) ?? { debut: hhmm(c.heure_debut), fin: hhmm(c.heure_fin), cases: {} };
    (l.cases[c.jour] = l.cases[c.jour] ?? []).push(c);
    parPlage.set(cle, l);
  }
  const lignes = Array.from(parPlage.values()).sort((a, b) => enMinutes(a.debut) - enMinutes(b.debut) || enMinutes(a.fin) - enMinutes(b.fin));
  return { jours: Array.from(jours).sort((a, b) => a - b), lignes };
}

// Volume hebdomadaire en heures entières (une plage de 55 minutes compte pour 1 h).
export function heuresSemaine(creneaux: Creneau[]): number {
  return creneaux.reduce((s, c) => s + heuresDePeriode(c.heure_debut, c.heure_fin), 0);
}
