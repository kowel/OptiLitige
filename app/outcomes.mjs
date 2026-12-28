// Résultats des litiges (page « Analyses & rapports ») : à la clôture, le service litige
// requalifie le dossier (« Résultat du litige »), par exemple en fraude. Ces chiffres montrent
// ce que deviennent réellement les litiges : part des fraudes, dossiers requalifiés, et les
// requalifications les plus fréquentes (type déclaré à l'ouverture → résultat final).

const clean = (v) =>
  String(v || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[’']/g, "'")
    .trim()
    .toLowerCase();

// Un résultat est une fraude dès que son libellé contient « fraude » (Fraude étiquette,
// Fraude mauvais produit reçu…), y compris pour les libellés ajoutés par les responsables.
export const isFraud = (outcome) => clean(outcome).includes('fraude');

// Le résultat est saisi en deux questions (bloc « Conclusion » de la fiche) :
//  1. Le litige est-il fondé ? Non → livraison conforme ou une fraude (le résultat lui-même) ;
//  2. s'il est fondé : ce qui s'est vraiment passé (colis perdu, retard, inversion…).
// Le résultat reste un seul champ (outcome) : statistiques, rapports et imports ne changent pas.

/** Filtre « Conclusion à la clôture » : choix en plus des résultats eux-mêmes (28/12/2026) */
export const OUTCOME_FILTERS = {
  fraud: 'Toutes les fraudes',
  none: 'À qualifier (clos sans conclusion)',
};

/** Le dossier passe-t-il ce filtre ? (fraud, none, un résultat précis, ou vide : tous) */
export function matchesOutcome(r, filter) {
  if (!filter) return true;
  const outcome = String(r?.outcome || '').trim();
  if (filter === 'none') return !outcome && r?.status === 'Résolu';
  if (filter === 'fraud') return isFraud(outcome);
  return outcome === filter;
}

/** Résultat « non fondé » : livraison conforme ou fraude */
export const isNotFounded = (outcome) =>
  clean(outcome) === 'livraison conforme' || isFraud(outcome);

/** Sépare la liste des résultats : non fondés (réponses « Non ») et natures d'un litige fondé */
export function splitOutcomes(list) {
  const all = [...new Set((list || []).map((o) => String(o || '').trim()).filter(Boolean))];
  return { notFounded: all.filter(isNotFounded), natures: all.filter((o) => !isNotFounded(o)) };
}

/** Réponse à « Le litige est-il fondé ? » pour un résultat : '' (à qualifier), 'oui' ou le résultat non fondé */
export const foundedChoice = (outcome) =>
  !String(outcome || '').trim() ? '' : isNotFounded(outcome) ? outcome : 'oui';

/** Nature proposée quand on répond « fondé » : le type déclaré s'il fait partie des natures */
export function natureFor(type, natures) {
  const t = clean(type);
  return (natures || []).find((n) => clean(n) === t) || '';
}

const pct = (n, total) => (total ? Math.round((n / total) * 100) : null);

/**
 * @param {object[]} records dossiers de la période
 * @returns {{ qualified: number, toQualify: number, fraud: number, fraudRate: number|null,
 *   fraudValue: number, requalified: number, requalifiedRate: number|null,
 *   byOutcome: { outcome: string, count: number, share: number|null, fraud: boolean }[],
 *   moves: { from: string, to: string, count: number }[] }}
 */
export function outcomeStats(records) {
  const counts = new Map();
  const moves = new Map();
  let qualified = 0,
    toQualify = 0,
    fraud = 0,
    fraudValue = 0,
    requalified = 0;
  for (const r of records || []) {
    const outcome = String(r.outcome || '').trim();
    if (!outcome) {
      if (r.status === 'Résolu') toQualify++;
      continue;
    }
    qualified++;
    counts.set(outcome, (counts.get(outcome) || 0) + 1);
    if (isFraud(outcome)) {
      fraud++;
      const value = Number(r.disputeValue) || Number(r.amount) || 0;
      fraudValue += value > 0 ? value : 0;
    }
    const from = String(r.type || '').trim();
    if (from && clean(from) !== clean(outcome)) {
      requalified++;
      const key = from + '\u0000' + outcome;
      moves.set(key, (moves.get(key) || 0) + 1);
    }
  }
  return {
    qualified,
    toQualify,
    fraud,
    fraudRate: pct(fraud, qualified),
    fraudValue: Math.round(fraudValue * 100) / 100,
    requalified,
    requalifiedRate: pct(requalified, qualified),
    byOutcome: [...counts]
      .map(([outcome, count]) => ({
        outcome,
        count,
        share: pct(count, qualified),
        fraud: isFraud(outcome),
      }))
      .sort((a, b) => b.count - a.count || a.outcome.localeCompare(b.outcome)),
    moves: [...moves]
      .map(([key, count]) => {
        const [from, to] = key.split('\u0000');
        return { from, to, count };
      })
      .sort((a, b) => b.count - a.count || a.from.localeCompare(b.from))
      .slice(0, 8),
  };
}
