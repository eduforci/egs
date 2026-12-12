// Résultats collectifs d'un semestre universitaire : classement, validés, statistiques par discipline,
// résultats globaux (garçons / filles) et repêchables. Fonctions pures, sans accès à la base.

import { calculerReleve, type EcDef, type NoteDef, type ParametresUniv, type UeDef } from '@/lib/univ-calcul';

export type EtudiantRes = { id: string; nom: string; prenoms: string; matricule: string | null; sexe: string | null };

export type Compte = { t: number; g: number; f: number };

export type LigneResultat = {
  etudiant_id: string;
  nom: string;
  prenoms: string;
  matricule: string | null;
  sexe: 'M' | 'F' | null;
  moyenne: number | null;
  credits_acquis: number;
  credits_total: number;
  mention: string;
  resultat: 'Validé' | 'Non validé' | 'Incomplet' | 'Absent';
  rang: number | null;
};

// 16 cases : 0 = « ≥ 15 », 1 à 5 = 14 à 10, 6 à 10 = 9 à 5, 11 à 15 = 4 à 0
export type StatDiscipline = {
  ec_id: string;
  intitule: string;
  ue: string;
  comptes: number[];
  effectif: number;
  admis: number;
  refuses: number;
  premiere: number | null;
  derniere: number | null;
  pct_admis: number | null;
};

export type ResultatParcours = {
  parcours_id: string;
  nom: string;
  semestre: number;
  credits_total: number;
  lignes: LigneResultat[];
  disciplines: StatDiscipline[];
  resume: { inscrits: Compte; presents: Compte; absents: Compte; valides: Compte; non_valides: Compte; incomplets: Compte };
  // admis par tranche de moyenne : ≥18, 17, … , 10 (9 cases) ; échoués : 9, 8, … , 0 (10 cases)
  tranches_admis: number[];
  tranches_echoues: number[];
  // non validés ayant au moins : seuil−0,20, −0,40, −0,60, −0,80, −1,00
  repechables: { seuils: number[]; comptes: number[]; total: Compte };
};

const sexeDe = (s: string | null): 'M' | 'F' | null => (s === 'M' || s === 'F' ? s : null);

export function compter(lignes: { sexe: 'M' | 'F' | null }[]): Compte {
  return { t: lignes.length, g: lignes.filter((l) => l.sexe === 'M').length, f: lignes.filter((l) => l.sexe === 'F').length };
}

const arrondi2 = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100;

export function calculerResultatsParcours(args: {
  p: ParametresUniv;
  parcours: { id: string; nom: string };
  semestre: number;
  annee: string;
  ues: UeDef[]; // UE du parcours pour ce semestre
  ecs: EcDef[]; // matières de ces UE
  etudiants: EtudiantRes[]; // étudiants inscrits à ce parcours pour cette année
  notesParEtudiant: Map<string, NoteDef[]>; // notes de l'année, déjà filtrées
}): ResultatParcours {
  const { p, parcours, semestre, annee, ues, ecs, etudiants, notesParEtudiant } = args;
  const creditsTotal = ues.reduce((s, u) => s + Number(u.credits), 0);

  const retenues = new Map<string, number[]>(); // ec_id -> notes retenues des présents
  const lignes: LigneResultat[] = etudiants.map((e) => {
    const base = { etudiant_id: e.id, nom: e.nom, prenoms: e.prenoms, matricule: e.matricule, sexe: sexeDe(e.sexe), rang: null as number | null };
    const releve = calculerReleve(p, ues, ecs, notesParEtudiant.get(e.id) ?? []);
    const sem = releve.semestres.find((s) => s.annee_scolaire === annee && s.parcours_id === parcours.id && s.semestre === semestre);
    if (!sem) {
      return { ...base, moyenne: null, credits_acquis: 0, credits_total: creditsTotal, mention: '', resultat: 'Absent' as const };
    }
    for (const u of sem.ues) for (const x of u.ecs) {
      if (x.retenue !== null) {
        const l = retenues.get(x.ec_id) ?? [];
        l.push(x.retenue);
        retenues.set(x.ec_id, l);
      }
    }
    return {
      ...base, moyenne: sem.moyenne, credits_acquis: sem.credits_acquis, credits_total: sem.credits_total || creditsTotal,
      mention: sem.mention, resultat: sem.resultat,
    };
  });

  // Classement (rangs ex æquo pour une même moyenne)
  const classes = lignes.filter((l) => l.moyenne !== null && l.resultat !== 'Absent')
    .sort((a, b) => (b.moyenne as number) - (a.moyenne as number) || a.nom.localeCompare(b.nom, 'fr') || a.prenoms.localeCompare(b.prenoms, 'fr'));
  classes.forEach((l, i) => {
    l.rang = i > 0 && classes[i - 1].moyenne === l.moyenne ? (classes[i - 1].rang as number) : i + 1;
  });
  const incomplets = lignes.filter((l) => l.moyenne === null && l.resultat !== 'Absent');
  const absents = lignes.filter((l) => l.resultat === 'Absent');
  const ordreNom = (a: LigneResultat, b: LigneResultat) => a.nom.localeCompare(b.nom, 'fr') || a.prenoms.localeCompare(b.prenoms, 'fr');
  incomplets.sort(ordreNom);
  absents.sort(ordreNom);
  const ordonnees = [...classes, ...incomplets, ...absents];

  const presents = ordonnees.filter((l) => l.resultat !== 'Absent');
  const valides = presents.filter((l) => l.resultat === 'Validé');
  const nonValides = presents.filter((l) => l.resultat === 'Non validé');

  // Tranches de moyennes
  const tranchesAdmis = new Array(9).fill(0) as number[];
  const tranchesEchoues = new Array(10).fill(0) as number[];
  for (const l of valides) {
    const k = Math.min(18, Math.max(10, Math.floor(l.moyenne as number)));
    tranchesAdmis[18 - k] += 1;
  }
  for (const l of nonValides) {
    const k = Math.min(9, Math.max(0, Math.floor(l.moyenne as number)));
    tranchesEchoues[9 - k] += 1;
  }

  // Repêchables : non validés dont la moyenne est proche du seuil du semestre
  const seuils = [0.2, 0.4, 0.6, 0.8, 1].map((d) => arrondi2(p.seuil_semestre - d));
  const comptesRep = seuils.map((s) => nonValides.filter((l) => (l.moyenne as number) >= s).length);
  const repLignes = nonValides.filter((l) => (l.moyenne as number) >= seuils[seuils.length - 1]);

  // Statistiques par discipline
  const uesTriees = [...ues].sort((a, b) => (a.code ?? '').localeCompare(b.code ?? '', 'fr', { numeric: true }) || a.intitule.localeCompare(b.intitule, 'fr'));
  const disciplines: StatDiscipline[] = [];
  for (const u of uesTriees) {
    for (const ec of ecs.filter((x) => x.ue_id === u.id)) {
      const notes = retenues.get(ec.id) ?? [];
      const comptes = new Array(16).fill(0) as number[];
      for (const v of notes) comptes[v >= 15 ? 0 : 15 - Math.max(0, Math.floor(v))] += 1;
      const admis = notes.filter((v) => v >= 10).length;
      disciplines.push({
        ec_id: ec.id, intitule: ec.intitule, ue: u.code ? `${u.code} · ${u.intitule}` : u.intitule,
        comptes, effectif: notes.length, admis, refuses: notes.length - admis,
        premiere: notes.length ? Math.max(...notes) : null,
        derniere: notes.length ? Math.min(...notes) : null,
        pct_admis: notes.length ? (admis / notes.length) * 100 : null,
      });
    }
  }

  return {
    parcours_id: parcours.id, nom: parcours.nom, semestre, credits_total: creditsTotal,
    lignes: ordonnees, disciplines,
    resume: {
      inscrits: compter(lignes), presents: compter(presents), absents: compter(absents),
      valides: compter(valides), non_valides: compter(nonValides), incomplets: compter(incomplets),
    },
    tranches_admis: tranchesAdmis, tranches_echoues: tranchesEchoues,
    repechables: { seuils, comptes: comptesRep, total: compter(repLignes) },
  };
}

// ——— Textes ———

const UNITES = ['zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize', 'dix-sept', 'dix-huit', 'dix-neuf'];
const DIZAINES = ['', '', 'vingt', 'trente', 'quarante', 'cinquante', 'soixante'];

// Nombre en lettres (0 à 999) pour la mention « au nombre de trois (3) étudiants ».
export function nombreEnLettres(n: number): string {
  if (n < 20) return UNITES[n];
  if (n < 70) {
    const d = Math.floor(n / 10);
    const u = n % 10;
    return DIZAINES[d] + (u === 0 ? '' : u === 1 ? ' et un' : `-${UNITES[u]}`);
  }
  if (n < 80) { const u = n - 60; return `soixante${u === 11 ? ' et onze' : `-${UNITES[u]}`}`; }
  if (n < 100) { const u = n - 80; return `quatre-vingt${u === 0 ? 's' : `-${UNITES[u]}`}`; }
  if (n < 1000) {
    const c = Math.floor(n / 100);
    const r = n % 100;
    if (c === 1) return r === 0 ? 'cent' : `cent ${nombreEnLettres(r)}`;
    return r === 0 ? `${UNITES[c]} cents` : `${UNITES[c]} cent ${nombreEnLettres(r)}`;
  }
  return String(n);
}

export const enLettresEtChiffres = (n: number) => `${nombreEnLettres(n)} (${n})`;

// « (dont 1 fille et 2 garçons) » ; vide si aucun sexe renseigné.
export function detailSexes(c: Compte): string {
  const parts: string[] = [];
  if (c.f > 0) parts.push(`${c.f} fille${c.f > 1 ? 's' : ''}`);
  if (c.g > 0) parts.push(`${c.g} garçon${c.g > 1 ? 's' : ''}`);
  return parts.length ? ` (dont ${parts.join(' et ')})` : '';
}
