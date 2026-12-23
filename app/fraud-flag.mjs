// « Suspicion de fraude » (23/12/2026) : repère posé ou retiré sur un dossier, comme « Client qui
// s'impatiente » (app/impatience.mjs). C'est un doute à vérifier, pas une conclusion : la fraude
// avérée reste le résultat du litige (« Fraude étiquette »…, app/outcomes.mjs).
import { ROLES } from './roles.mjs';

export const FRAUD_LABEL = 'Suspicion de fraude';
/** Filtre « Suspicion de fraude » (liste, Vue d'ensemble, Analyses, rapports) */
export const FRAUD_FILTERS = { yes: 'Avec suspicion', no: 'Sans suspicion' };
const MAX_LOG = 50;

/** Peut poser ou retirer le repère : tous les services */
export const canFlagFraud = (role) => ROLES.includes(role);

/**
 * Pose (on = true) ou retire le repère (modifie le dossier sur place), y compris sur un dossier
 * résolu. Rien dans l'historique, qui s'imprime dans la fiche PDF transmise à l'extérieur : qui
 * l'a posé et quand est gardé dans fraudLog (affiché au survol).
 * Renvoie un message d'erreur, ou null.
 * @param {any} r dossier
 * @param {boolean} on
 * @param {{ email: string, name: string, role: string }} member
 * @param {string} now date ISO
 */
export function setFraudFlag(r, on, member, now) {
  if (!canFlagFraud(member?.role)) return 'Suspicion de fraude non autorisée pour ce rôle.';
  on = !!on;
  if (!!r.fraudSuspected === on) return null;
  r.fraudSuspected = on;
  r.fraudLog = [
    ...(Array.isArray(r.fraudLog) ? r.fraudLog : []),
    { on, date: now, by: String(member.email || '').toLowerCase(), name: member.name },
  ].slice(-MAX_LOG);
  return null;
}

/** Dernière pose du repère (ou null) : { on, date, by, name } */
export function lastFraudFlag(r) {
  const log = Array.isArray(r?.fraudLog) ? r.fraudLog : [];
  return log.filter((e) => e.on).at(-1) || null;
}

/** Le dossier passe-t-il le filtre ? (yes, no, ou vide : tous) */
export const matchesFraud = (r, filter) =>
  !filter || (filter === 'yes' ? !!r?.fraudSuspected : !r?.fraudSuspected);
