// Attribution d'un dossier (23/12/2026) : à la personne qui le crée, sauf autre choix à la création.
// Le Service Litige traite tous les dossiers : un dossier attribué à son créateur, ou à un agent
// RC ou SAV, reste donc dans sa file. Seul un dossier confié à un autre agent qui traite les
// litiges en sort.
import { treatsDisputes } from './roles.mjs';

const low = (v) => String(v || '').toLowerCase();

/**
 * Attribution d'un nouveau dossier. La date (assignedAt) déclenche la notification « Dossier
 * attribué » : seulement si le dossier est confié à quelqu'un d'autre.
 * @param {string} creator e-mail du créateur
 * @param {string | undefined} chosen e-mail choisi dans le formulaire (vide : le créateur)
 * @param {string} now date ISO
 * @returns {{ assignee: string, assignedAt?: string }}
 */
export function initialAssignment(creator, chosen, now) {
  return !chosen || low(chosen) === low(creator)
    ? { assignee: creator }
    : { assignee: String(chosen), assignedAt: now };
}

/** Adresses des agents qui traitent les litiges (Service Litige, Responsables, Admins) */
export const treatersOf = (members) =>
  new Set((members || []).filter((m) => treatsDisputes(m.role)).map((m) => low(m.email)));

/**
 * Le dossier est-il dans la file de cet agent du Service Litige ?
 * @param {any} r dossier
 * @param {string} email agent
 * @param {Set<string>} [treaters] agents qui traitent (absent : toute personne attribuée en est un)
 */
export function inQueueOf(r, email, treaters) {
  const to = low(r?.assignee);
  return !to || to === low(email) || to === low(r.creator) || (!!treaters && !treaters.has(to));
}
