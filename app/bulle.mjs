// Thème « Bulle » (15/12/2026) : une petite boule rose qui chante, réservée à une seule personne
// de l'équipe. Son adresse n'est pas écrite dans le code (visible dans le navigateur) : seule son
// empreinte SHA-256 y figure. Composant : app/bulle.tsx.

export const BULLE_KEY = 'optilitige-bulle';
export const BULLE_EVENT = 'optilitige-bulle';
/** Dernier « bonjour » de Bulle (une fois par jour) */
export const BULLE_HELLO_KEY = 'optilitige-bulle-bonjour';
export const BULLE_SALT = 'optilitige-rose:';
/** Empreinte de l'adresse de la personne à qui le thème est réservé */
export const BULLE_HASH = 'da70eaf9c7fb27ad979a8c1a11440b3d8f61349b547382778ac6abd341a41f40';

/** Texte haché pour une adresse (minuscules, sans espaces autour) */
export const bulleInput = (email) =>
  BULLE_SALT +
  String(email || '')
    .trim()
    .toLowerCase();

/**
 * Thème affiché ? Seulement pour la bonne personne (ou « demo » forcé pour les essais et
 * captures). Son choix « off » est respecté ; par défaut activé, sauf navigateur piloté.
 */
export function bulleEnabled(stored, { owner, automated }) {
  if (stored === 'demo') return true;
  if (!owner) return false;
  if (stored === 'on') return true;
  if (stored === 'off') return false;
  return !automated;
}
