// Source unique : quels menus (et pages) sont réservés à quels espaces de travail.
// Un lien absent de cette liste est COMMUN : visible pour tous les espaces.
// Pour corriger la visibilité d'un menu, il suffit de modifier la ligne correspondante ici.
//
// Rappel : « secondaire » regroupe le collège, le lycée général, technique et professionnel.
// Le supérieur (grandes écoles, université) est un espace à part.
import type { EspaceCode } from '@/lib/espaces';

const CYCLES_SCOLAIRES: EspaceCode[] = ['maternelle', 'primaire', 'secondaire'];
const SECONDAIRE: EspaceCode[] = ['secondaire'];
const SUPERIEUR: EspaceCode[] = ['superieur'];

export const ROUTES_PAR_ESPACE: Record<string, EspaceCode[]> = {
  // Cycles scolaires (tout sauf supérieur)
  '/chef/bulletins': CYCLES_SCOLAIRES,
  '/direction/modele-bulletin': CYCLES_SCOLAIRES,
  '/direction/cloture': CYCLES_SCOLAIRES,
  '/directeur/notes-validation': CYCLES_SCOLAIRES,
  '/directeur/bulletins': CYCLES_SCOLAIRES,

  // Élèves, classes, parents : vocabulaire du primaire et du secondaire.
  // Le supérieur a ses propres menus (étudiants, filières, relevés) sous /direction/universite.
  '/chef/classes': CYCLES_SCOLAIRES,
  '/chef/eleves': CYCLES_SCOLAIRES, // inclut « Nouvel élève »
  '/chef/parents': CYCLES_SCOLAIRES,
  '/impressions/bilan-annuel': CYCLES_SCOLAIRES,
  '/direction/emploi-du-temps': CYCLES_SCOLAIRES, // par classe ; le supérieur a le sien (par filière) sous /direction/universite/emploi-du-temps

  // Aussi utile en maternelle et en primaire (CP1 A, CP1 B...) : tous les cycles scolaires
  '/chef/eleves/repartition': CYCLES_SCOLAIRES,
  '/chef/eleves/repartition-auto': CYCLES_SCOLAIRES,
  '/repartition': CYCLES_SCOLAIRES,
  '/importation': CYCLES_SCOLAIRES, // import des notes par fichier

  // Secondaire uniquement (général, technique, professionnel) :
  // examens, résultats, absences, transferts entre établissements,
  // volumes horaires officiels, orientation (CIO), statistiques DESPS et AGFNE,
  // transmission directe des notes à la DESPS.
  // Le primaire, la maternelle et le supérieur relèvent d'autres structures pour ces suivis.
  '/chef/examens': SECONDAIRE,
  '/directeur/resultats': SECONDAIRE,
  '/directeur/absences': SECONDAIRE,
  '/transferts': SECONDAIRE,
  '/direction/planning': SECONDAIRE,
  '/direction/cio': SECONDAIRE,
  '/direction/recueil-moyennes': SECONDAIRE,
  '/directeur-etudes/desps': SECONDAIRE,
  '/directeur-etudes/agfne': SECONDAIRE,
  '/direction/transmission-desps': SECONDAIRE,
  '/direction/notes-transmises': SECONDAIRE,

  // Remontée officielle : une section par cycle
  '/direction/remontee/maternelle': ['maternelle'],
  '/direction/remontee/primaire': ['primaire'],
  '/direction/remontee/cepe': ['primaire'],

  // Supérieur uniquement
  '/chef/diplomes': SUPERIEUR,
  '/direction/universite': SUPERIEUR,
  '/direction/vacations': SUPERIEUR, // inclut /direction/vacations/contrats
};

// Espaces requis pour une adresse (ou null si la page est commune).
// Fonctionne aussi pour les sous-pages : /direction/planning/enseignants, etc.
export function espacesDeRoute(cheminBrut: string): EspaceCode[] | null {
  const chemin = cheminBrut.split('?')[0].split('#')[0];
  if (ROUTES_PAR_ESPACE[chemin]) return ROUTES_PAR_ESPACE[chemin];
  const cle = Object.keys(ROUTES_PAR_ESPACE).find((k) => chemin.startsWith(k + '/'));
  return cle ? ROUTES_PAR_ESPACE[cle] : null;
}

// Espaces effectivement pris en compte :
// si l'école n'a aucun espace enregistré (anciennes écoles), comportement historique : cycles scolaires.
function espacesEffectifs(espaces: EspaceCode[]): EspaceCode[] {
  return espaces.length > 0 ? espaces : CYCLES_SCOLAIRES;
}

// Une page est autorisée si l'un des espaces de l'utilisateur est autorisé pour cette adresse.
// Utilisé par le middleware (accès direct par adresse).
export function routeAutorisee(chemin: string, espaces: EspaceCode[]): boolean {
  const requis = espacesDeRoute(chemin);
  if (!requis) return true;
  return espacesEffectifs(espaces).some((e) => requis.includes(e));
}

// Un menu s'affiche si la page est autorisée.
// - menu commun : toujours affiché
// - chargement en cours : les menus spécifiques restent cachés (évite qu'ils clignotent)
export function menuVisible(href: string, visibles: EspaceCode[], pret: boolean): boolean {
  if (!espacesDeRoute(href)) return true;
  if (!pret) return false;
  return routeAutorisee(href, visibles);
}
