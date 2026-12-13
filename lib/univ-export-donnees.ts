// Contenu des documents de résultats universitaires, prêt à exporter en Excel ou en PDF.
// Fonctions pures : elles reproduisent les tableaux affichés sur la page « Résultats et listes ».

import { detailSexes, enLettresEtChiffres, type Compte, type ResultatParcours } from '@/lib/univ-resultats';

export type Etab = { nom: string; ville: string | null; adresse: string | null; telephone: string | null };
export type DonneesResultats = { annee: string; semestre: number; etablissement: Etab; parcours: ResultatParcours[] };
export type Vue = 'valides' | 'generale' | 'disciplines' | 'credits' | 'tranches';

// Cellule d'en-tête : texte simple, ou texte fusionné sur cs colonnes et rs lignes.
export type Cellule = string | { c: string; cs?: number; rs?: number };
export type Corps = string | number;

export type Bloc = {
  titre?: string;
  head: Cellule[][];
  body: Corps[][];
  gauche: number[]; // colonnes alignées à gauche (les autres sont centrées)
  deci: number[]; // colonnes numériques à deux décimales
  gras: number[]; // lignes du corps en gras (totaux)
};

export type DocumentExport = {
  code: string;
  feuille: string;
  fichier: string;
  titre: string;
  parcours?: string;
  sousTitre?: string;
  blocs: Bloc[];
  notes: string[];
  paysage: boolean;
  signatures: boolean;
};

const pad2 = (n: number) => String(n).padStart(2, '0');
const pct = (a: number, b: number) => (b > 0 ? `${((100 * a) / b).toFixed(2).replace('.', ',')}%` : '');
const cc = (c: Compte): Corps[] => [c.t || '', c.g || '', c.f || ''];
const sommeCompte = (l: Compte[]): Compte => ({ t: l.reduce((s, c) => s + c.t, 0), g: l.reduce((s, c) => s + c.g, 0), f: l.reduce((s, c) => s + c.f, 0) });
const joindre = (parts: string[]) => (parts.length <= 1 ? parts.join('') : `${parts.slice(0, -1).join(', ')} et ${parts[parts.length - 1]}`);
const motEtudiants = (n: number) => `étudiant${n > 1 ? 's' : ''}`;
const virgule2 = (v: number) => v.toFixed(2).replace('.', ',');

export function slug(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40);
}

export function phraseValides(p: ResultatParcours): string {
  const n = p.resume.valides.t;
  return n === 0
    ? "Aucun étudiant n'a validé l'ensemble des crédits."
    : `Arrêtée la présente liste au nombre de ${enLettresEtChiffres(n)} ${motEtudiants(n)} ayant validé${detailSexes(p.resume.valides)}.`;
}

export function phraseGenerale(p: ResultatParcours): string {
  const r = p.resume;
  const total = p.lignes.length;
  const parts = [`${r.valides.t} ayant validé`, `${r.non_valides.t} n'ayant pas validé`];
  if (r.incomplets.t > 0) parts.push(`${r.incomplets.t} dossier${r.incomplets.t > 1 ? 's' : ''} incomplet${r.incomplets.t > 1 ? 's' : ''}`);
  if (r.absents.t > 0) parts.push(`${r.absents.t} absent${r.absents.t > 1 ? 's' : ''}`);
  return `Arrêtée la présente liste au nombre de ${enLettresEtChiffres(total)} ${motEtudiants(total)}, dont ${joindre(parts)}.`;
}

function base(d: DonneesResultats, code: string, feuille: string, titre: string, p?: ResultatParcours): Pick<DocumentExport, 'code' | 'feuille' | 'fichier' | 'titre' | 'parcours'> {
  return {
    code, feuille, titre, parcours: p?.nom,
    fichier: `Resultats_S${d.semestre}_${d.annee}_${code}${p ? `_${slug(p.nom)}` : ''}`,
  };
}

// Construit le document d'une vue. Retourne null si la vue demande un parcours et qu'il manque.
export function construireDocument(vue: Vue, d: DonneesResultats, p?: ResultatParcours): DocumentExport | null {
  const toutes = d.parcours;

  if (vue === 'valides') {
    if (!p) return null;
    const lignes = p.lignes.filter((l) => l.resultat === 'Validé');
    return {
      ...base(d, 'Valides', `Validés ${p.nom}`, "Résultat d'examen", p),
      sousTitre: "Les étudiants dont les noms suivent, classés par ordre de mérite, ont validé l'ensemble des crédits",
      blocs: [{
        head: [['Rang', 'Matricule', 'Nom', 'Prénoms', 'Moyenne', 'Crédits', 'Mention']],
        body: lignes.map((l) => [pad2(l.rang ?? 0), l.matricule || '', l.nom.toUpperCase(), l.prenoms, l.moyenne ?? '', `${l.credits_acquis}/${l.credits_total}`, l.mention]),
        gauche: [1, 2, 3, 6], deci: [4], gras: [],
      }],
      notes: [phraseValides(p)], paysage: false, signatures: true,
    };
  }

  if (vue === 'generale') {
    if (!p) return null;
    return {
      ...base(d, 'Generale', `Générale ${p.nom}`, "Résultat d'examen", p),
      sousTitre: 'Liste générale des étudiants (validés et non validés) classés par ordre de mérite',
      blocs: [{
        head: [['Rang', 'Matricule', 'Nom', 'Prénoms', 'Moyenne', 'Crédits', 'Mention', 'Décision']],
        body: p.lignes.map((l) => [
          l.rang ? pad2(l.rang) : '', l.matricule || '', l.nom.toUpperCase(), l.prenoms, l.moyenne ?? '',
          l.resultat === 'Absent' ? '' : `${l.credits_acquis}/${l.credits_total}`, l.mention, l.resultat.toUpperCase(),
        ]),
        gauche: [1, 2, 3, 6, 7], deci: [4], gras: [],
      }],
      notes: [phraseGenerale(p)], paysage: false, signatures: true,
    };
  }

  if (vue === 'disciplines') {
    if (!p) return null;
    const chiffres = ['15', '14', '13', '12', '11', '10', '9', '8', '7', '6', '5', '4', '3', '2', '1', '0'];
    return {
      ...base(d, 'Disciplines', `Disciplines ${p.nom}`, 'Statistiques des résultats par discipline', p),
      blocs: [{
        head: [
          [{ c: 'Disciplines', rs: 2 }, '≥', { c: '10 à 14', cs: 5 }, { c: '5 à 9', cs: 5 }, { c: '0 à 4', cs: 5 },
            { c: 'Nb admis', rs: 2 }, { c: 'Nb refusés', rs: 2 }, { c: '1ère note', rs: 2 }, { c: 'Dern. note', rs: 2 }, { c: '% admis', rs: 2 }],
          chiffres,
        ],
        body: p.disciplines.map((x) => [
          x.intitule, ...x.comptes.map((c) => c || ''),
          x.effectif ? x.admis : '', x.effectif ? x.refuses : '',
          x.premiere ?? '', x.derniere ?? '', x.pct_admis === null ? '' : `${virgule2(x.pct_admis)} %`,
        ]),
        gauche: [0], deci: [19, 20], gras: [],
      }],
      notes: ['Notes ramenées sur 20. Admis = note ≥ 10/20. Note retenue : meilleure des deux sessions si le rattrapage est activé.'],
      paysage: true, signatures: false,
    };
  }

  const tot = {
    inscrits: sommeCompte(toutes.map((x) => x.resume.inscrits)),
    presents: sommeCompte(toutes.map((x) => x.resume.presents)),
    absents: sommeCompte(toutes.map((x) => x.resume.absents)),
    valides: sommeCompte(toutes.map((x) => x.resume.valides)),
    non_valides: sommeCompte(toutes.map((x) => x.resume.non_valides)),
  };

  if (vue === 'credits') {
    const dec = (c: Compte, pres: Compte): Corps[] => [...cc(c), pct(c.t, pres.t), pct(c.g, pres.g), pct(c.f, pres.f)];
    const ligne = (nom: string, r: { inscrits: Compte; presents: Compte; absents: Compte; valides: Compte; non_valides: Compte }): Corps[] =>
      [nom, ...cc(r.inscrits), ...cc(r.presents), ...cc(r.absents), ...dec(r.valides, r.presents), ...dec(r.non_valides, r.presents)];
    const corps = toutes.map((x) => ligne(x.nom, x.resume));
    corps.push(ligne('TOTAL', tot));
    const tgf = ['T', 'G', 'F'];
    const six = ['T', 'G', 'F', '%', '% G', '% F'];
    const incompl = toutes.reduce((s, x) => s + x.resume.incomplets.t, 0);
    return {
      ...base(d, 'Globaux_credits', 'Globaux crédits', 'Résultats globaux'),
      sousTitre: 'Validation des crédits — garçons (G) + filles (F) — pourcentages calculés sur les présents',
      blocs: [{
        head: [
          [{ c: 'Parcours', rs: 2 }, { c: 'Inscrits', cs: 3 }, { c: 'Présents', cs: 3 }, { c: 'Absents', cs: 3 }, { c: 'Validés', cs: 6 }, { c: 'Non validés', cs: 6 }],
          [...tgf, ...tgf, ...tgf, ...six, ...six],
        ],
        body: corps, gauche: [0], deci: [], gras: [corps.length - 1],
      }],
      notes: incompl > 0 ? [`${incompl} dossier(s) incomplet(s) (notes manquantes) ne sont comptés ni validés ni non validés.`] : [],
      paysage: true, signatures: false,
    };
  }

  // tranches
  const somme = (get: (x: ResultatParcours) => number[], n: number) => Array.from({ length: n }, (_, i) => toutes.reduce((s, x) => s + get(x)[i], 0));
  const ligneTr = (nom: string, res: { inscrits: Compte; presents: Compte; absents: Compte; valides: Compte; non_valides: Compte }, adm: number[], ech: number[]): Corps[] => [
    nom, res.inscrits.t || '', res.inscrits.f || '', res.presents.t || '', res.presents.f || '', res.absents.t || '', res.absents.f || '',
    ...adm.map((c) => c || ''), res.valides.t || '', res.valides.f || '', pct(res.valides.t, res.presents.t),
    ...ech.map((c) => c || ''), res.non_valides.t || '', res.non_valides.f || '', pct(res.non_valides.t, res.presents.t),
  ];
  const corpsTr = toutes.map((x) => ligneTr(x.nom, x.resume, x.tranches_admis, x.tranches_echoues));
  corpsTr.push(ligneTr('TOTAL', tot, somme((x) => x.tranches_admis, 9), somme((x) => x.tranches_echoues, 10)));

  const seuils = toutes[0]?.repechables.seuils ?? [9.8, 9.6, 9.4, 9.2, 9];
  const totRep = seuils.map((_, i) => toutes.reduce((s, x) => s + x.repechables.comptes[i], 0));
  const totRepCompte = sommeCompte(toutes.map((x) => x.repechables.total));
  const corpsRep: Corps[][] = toutes.map((x) => [x.nom, ...x.repechables.comptes, x.repechables.total.t, x.repechables.total.f, pct(x.repechables.total.t, x.resume.presents.t)]);
  corpsRep.push(['TOTAL', ...totRep, totRepCompte.t, totRepCompte.f, pct(totRepCompte.t, tot.presents.t)]);

  return {
    ...base(d, 'Globaux_tranches', 'Globaux tranches', 'Résultats globaux'),
    sousTitre: 'Répartition par tranches de moyennes — garçons + filles',
    blocs: [
      {
        head: [
          [{ c: 'Parcours', rs: 2 }, { c: 'Inscrits', cs: 2 }, { c: 'Présents', cs: 2 }, { c: 'Absents', cs: 2 }, { c: 'Admis', cs: 12 }, { c: 'Échoués', cs: 13 }],
          ['T', 'DF', 'T', 'DF', 'T', 'DF',
            '≥18', '17', '16', '15', '14', '13', '12', '11', '10', 'T', 'DF', '%',
            '≥9', '8', '7', '6', '5', '4', '3', '2', '1', '0', 'T', 'DF', '%'],
        ],
        body: corpsTr, gauche: [0], deci: [], gras: [corpsTr.length - 1],
      },
      {
        titre: 'Peuvent être repêchés (non validés proches du seuil)',
        head: [['Parcours', ...seuils.map((s) => `≥ ${virgule2(s)}`), 'T', 'DF', '%']],
        body: corpsRep, gauche: [0], deci: [], gras: [corpsRep.length - 1],
      },
    ],
    notes: ['DF = dont filles. Pourcentages calculés sur les présents.'],
    paysage: true, signatures: false,
  };
}

// Tous les documents du semestre : par parcours (validés, générale, disciplines), puis les résultats globaux.
export function documentsDuSemestre(d: DonneesResultats): DocumentExport[] {
  const docs: DocumentExport[] = [];
  for (const p of d.parcours) {
    if (p.lignes.length === 0 && p.disciplines.length === 0) continue;
    for (const v of ['valides', 'generale', 'disciplines'] as Vue[]) {
      const x = construireDocument(v, d, p);
      if (x) docs.push(x);
    }
  }
  if (d.parcours.length > 0) {
    for (const v of ['credits', 'tranches'] as Vue[]) {
      const x = construireDocument(v, d);
      if (x) docs.push(x);
    }
  }
  return docs;
}

// Aplatit un en-tête à cellules fusionnées en tableau de texte + liste de fusions (pour Excel).
export function aplatirEntete(head: Cellule[][]): { aoa: string[][]; merges: { r1: number; c1: number; r2: number; c2: number }[]; colonnes: number } {
  const occupe: boolean[][] = head.map(() => []);
  const aoa: string[][] = head.map(() => []);
  const merges: { r1: number; c1: number; r2: number; c2: number }[] = [];
  let colonnes = 0;
  head.forEach((ligne, r) => {
    let col = 0;
    for (const cell of ligne) {
      while (occupe[r][col]) col++;
      const spec = typeof cell === 'string' ? { c: cell, cs: 1, rs: 1 } : { c: cell.c, cs: cell.cs ?? 1, rs: cell.rs ?? 1 };
      aoa[r][col] = spec.c;
      for (let dr = 0; dr < spec.rs; dr++) for (let dc = 0; dc < spec.cs; dc++) if (occupe[r + dr]) occupe[r + dr][col + dc] = true;
      if (spec.cs > 1 || spec.rs > 1) merges.push({ r1: r, c1: col, r2: r + spec.rs - 1, c2: col + spec.cs - 1 });
      col += spec.cs;
      colonnes = Math.max(colonnes, col);
    }
  });
  for (const l of aoa) for (let i = 0; i < colonnes; i++) if (l[i] === undefined) l[i] = '';
  return { aoa, merges, colonnes };
}
