'use client';
import { costOf } from './responsibility.mjs';
import type { Dossier } from './types';

// Bilan de la fiche : ce qui a été donné au client, moins l'indemnisation du transporteur et la
// valeur récupérée = reste à notre charge (app/responsibility.mjs, même calcul que les analyses).

const eur = (v: number) =>
  new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(v || 0);

export default function CostSummary({ record }: { record: Dossier }) {
  const c = costOf(record);
  const rows = [
    ['Avoir ou remboursement', c.credit],
    ['Produit renvoyé au client', c.resent],
    ['Frais engagés', c.fees],
  ].filter(([, v]) => v) as [string, number][];
  return (
    <div className="cost-summary" aria-label="Calcul du reste à charge">
      {rows.length ? (
        rows.map(([l, v]) => (
          <div key={l}>
            <span>{l}</span>
            <span>{eur(v)}</span>
          </div>
        ))
      ) : (
        <div>
          <span>Rien donné au client</span>
          <span>{eur(0)}</span>
        </div>
      )}
      {c.compensated > 0 && (
        <div>
          <span>− Indemnisation du transporteur</span>
          <span>{eur(c.compensated)}</span>
        </div>
      )}
      {c.recovered > 0 && (
        <div>
          <span>− Valeur récupérée</span>
          <span>{eur(c.recovered)}</span>
        </div>
      )}
      <div className={'cost-total ' + (c.loss > 0 ? 'loss' : 'zero')}>
        <span>Reste à notre charge</span>
        <span>{eur(c.loss)}</span>
      </div>
    </div>
  );
}
