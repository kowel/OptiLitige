// Rôles de l'outil et ce que chacun peut faire, en un seul endroit.
//
// - RC, SAV : créent les litiges et les suivent.
// - Service Litige : traite les litiges, les transporteurs et les avoirs.
// - Responsable : rôle créé le 20/11/2026 ; comme le Service Litige (traitement, Analyses litiges)
//   et, depuis le 30/11/2026, crée aussi des dossiers (bouton « Nouveau litige »).
// - Admin (anciennement « Responsables ») : tout, dont Équipe & accès, Paramètres, Contentieux.

export const ROLES = ['RC', 'SAV', 'Service Litige', 'Responsable', 'Admin'];

/** Administrateur de l'outil : équipe, paramètres, contentieux, validations d'avoir */
export const isAdmin = (role) => role === 'Admin';

/** Traite les litiges (traitement, transporteur, montants, avoirs) */
export const treatsDisputes = (role) => ['Service Litige', 'Responsable', 'Admin'].includes(role);

/** Peut clôturer un dossier (fenêtre « Clôturer ») : tous les services depuis le 01/12/2026 */
export const closesDisputes = (role) => ROLES.includes(role);

/** Statuts d'où l'on peut clôturer */
export const CLOSABLE_STATUSES = ['Pris en charge', 'En attente RC', 'Réouvert'];

/** Clôture par un service qui ne traite pas les litiges (RC, SAV) : seul le passage en « Résolu » */
export const closesAsOther = (role, from, to) =>
  !treatsDisputes(role) &&
  closesDisputes(role) &&
  to === 'Résolu' &&
  CLOSABLE_STATUSES.includes(from);

/** Voit le menu « Analyses litiges » */
export const seesAnalytics = (role) => ['Service Litige', 'Responsable', 'Admin'].includes(role);

/** Crée et suit ses propres litiges (« Ma data » : ses propres chiffres) */
export const createsDisputes = (role) => role === 'RC' || role === 'SAV';
