// Bons de transport utilisés pour solutionner le client (renvoi d'un produit, échange…).
// Partagé par l'API (app/api/data/route.ts), la démonstration (app/page.tsx), l'onglet
// « Bons de transport » (app/transport-vouchers.tsx), Analyses litiges et les tests.
//
// Le Service Litige (et les rôles qui traitent les dossiers) ajoute une ou plusieurs lignes
// (n° du bon) ou en retire une. Chaque ajout ou retrait est noté dans l'historique.

import { treatsDisputes } from './roles.mjs';

export const MAX_VOUCHERS_PER_RECORD = 50;
export const MAX_VOUCHER_LENGTH = 60;

/** N° de bon nettoyé (espaces en trop retirés) */
export function cleanVoucherNumber(value) {
  return String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Applique « voucher-add » (numbers : liste de n°) ou « voucher-delete » (voucherId) au dossier r
 * (modifié sur place). Renvoie { error, status } en cas de refus, sinon { message }.
 */
export function applyVoucherAction(r, b, member, now, newId = () => crypto.randomUUID()) {
  if (!treatsDisputes(member.role))
    return { error: 'Bons de transport réservés au service litige.', status: 403 };
  const list = Array.isArray(r.transportVouchers) ? [...r.transportVouchers] : [];
  r.history = r.history || [];
  if (b.action === 'voucher-add') {
    if (!Array.isArray(b.numbers) || b.numbers.length > MAX_VOUCHERS_PER_RECORD)
      return { error: 'Liste de bons de transport invalide.', status: 400 };
    const numbers = [...new Set(b.numbers.map(cleanVoucherNumber).filter(Boolean))];
    if (!numbers.length)
      return { error: 'Saisissez au moins un n° de bon de transport.', status: 400 };
    const long = numbers.find((n) => n.length > MAX_VOUCHER_LENGTH);
    if (long)
      return {
        error: 'N° de bon trop long (' + MAX_VOUCHER_LENGTH + ' caractères maximum) : ' + long,
        status: 400,
      };
    const known = new Set(list.map((v) => v.number.toLowerCase()));
    const already = numbers.filter((n) => known.has(n.toLowerCase()));
    if (already.length)
      return { error: 'Déjà noté sur ce dossier : ' + already.join(', '), status: 400 };
    if (list.length + numbers.length > MAX_VOUCHERS_PER_RECORD)
      return {
        error: MAX_VOUCHERS_PER_RECORD + ' bons de transport maximum par dossier.',
        status: 400,
      };
    for (const number of numbers)
      list.push({ id: newId(), number, author: member.name, email: member.email, date: now });
    r.transportVouchers = list;
    r.history.push({
      date: now,
      text:
        (numbers.length > 1 ? 'Bons de transport ajoutés : ' : 'Bon de transport ajouté : ') +
        numbers.join(', '),
      author: member.name,
    });
    return {
      message:
        numbers.length > 1
          ? numbers.length + ' bons de transport ajoutés'
          : 'Bon de transport ajouté',
    };
  }
  if (b.action === 'voucher-delete') {
    const gone = list.find((v) => v.id === b.voucherId);
    if (!gone) return { error: 'Bon de transport introuvable. Actualisez la page.', status: 404 };
    r.transportVouchers = list.filter((v) => v.id !== gone.id);
    r.history.push({
      date: now,
      text: 'Bon de transport retiré : ' + gone.number,
      author: member.name,
    });
    return { message: 'Bon de transport retiré' };
  }
  return { error: 'Action inconnue.', status: 400 };
}

/** Nombre de bons de transport notés sur ces dossiers, et nombre de dossiers concernés */
export function voucherStats(records) {
  let count = 0,
    dossiers = 0;
  for (const r of records) {
    const n = (r.transportVouchers || []).length;
    count += n;
    if (n) dossiers++;
  }
  return { count, dossiers };
}
