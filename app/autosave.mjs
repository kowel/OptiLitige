// Enregistrement automatique du traitement d'un dossier (04/12/2026).
// Le formulaire « Traitement » s'enregistre seul peu après chaque modification, sauf pour la
// clôture (passage à « Résolu ») et la réouverture, qui restent des gestes volontaires.

/** Délai après la dernière modification avant l'enregistrement automatique (ms) */
export const AUTOSAVE_DELAY = 1500;

/** Statuts qu'on ne rejoint jamais sans cliquer : clôture et réouverture */
export const MANUAL_STATUSES = ['Résolu', 'Réouvert'];

/**
 * Pourquoi l'enregistrement automatique attend : '' s'il peut avoir lieu.
 * clientOnly : RC et SAV, qui n'enregistrent que le volet « Côté client » (le statut, lui,
 * s'enregistre avec le bouton).
 * @param {{ canEdit: boolean, clientOnly?: boolean, from: string, to: string, valid: boolean, stale?: boolean }} s
 */
export function autosaveBlock({ canEdit, clientOnly, from, to, valid, stale }) {
  if (!canEdit && !clientOnly) return 'Enregistrement manuel pour ce service';
  if (canEdit && to !== from && MANUAL_STATUSES.includes(to))
    return to === 'Résolu'
      ? 'Clôture : cliquez sur « Enregistrer le traitement » pour la valider'
      : 'Réouverture : indiquez le motif puis cliquez sur « Enregistrer le traitement »';
  if (stale) return 'Un collègue a modifié ce dossier : actualisez avant de continuer';
  if (!valid) return 'Complétez les champs obligatoires pour l’enregistrement automatique';
  return '';
}

/** Ligne d'historique des enregistrements sans changement de statut */
export const INFO_LINE = 'Informations mises à jour';

/**
 * Historique : les enregistrements successifs d'un même agent (moins de 10 minutes d'écart,
 * sans changement de statut) tiennent sur une seule ligne « Informations mises à jour », dont
 * la date avance. Sinon une ligne est ajoutée. Modifie `history` et le renvoie.
 * @param {{date: string, text: string, author: string}[]} history
 */
export function pushInfoLine(history, author, now, gapMs = 10 * 60 * 1000) {
  const last = history[history.length - 1];
  if (
    last &&
    last.text === INFO_LINE &&
    last.author === author &&
    Date.parse(now) - Date.parse(last.date) < gapMs
  )
    last.date = now;
  else history.push({ date: now, text: INFO_LINE, author });
  return history;
}
