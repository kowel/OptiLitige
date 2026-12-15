// Décorations de Noël (15/12/2026) : neige, traîneau et guirlande, du 1er décembre au 6 janvier.
// Choix propre à chaque ordinateur (bouton Apparence), activé par défaut pendant la saison.
// Composant : app/christmas.tsx.

export const NOEL_KEY = 'optilitige-noel';
/** Événement envoyé quand le choix change (même onglet) */
export const NOEL_EVENT = 'optilitige-noel';

/** Saison des décorations : du 1er décembre au 6 janvier inclus */
export function inChristmasSeason(date = new Date()) {
  const month = date.getMonth();
  return month === 11 || (month === 0 && date.getDate() <= 6);
}

/**
 * Décorations affichées ? Hors saison : jamais. Choix enregistré « on » / « off » respecté ;
 * sans choix : oui, sauf pour un navigateur piloté (tests automatiques, captures du guide).
 */
export function noelEnabled(stored, { season, automated }) {
  if (!season) return false;
  if (stored === 'on') return true;
  if (stored === 'off') return false;
  return !automated;
}

/** Jours restants avant le 25 décembre (0 le jour de Noël, null après) */
export function daysUntilChristmas(date = new Date()) {
  if (date.getMonth() !== 11 || date.getDate() > 25) return null;
  return 25 - date.getDate();
}
