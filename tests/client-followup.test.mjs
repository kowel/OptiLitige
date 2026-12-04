import test from 'node:test';
import assert from 'node:assert/strict';
import { applyClientFollowup } from '../app/client-followup.mjs';

const stages = ['En attente réponse transporteur', 'PAD', 'Solution apportée'];
const base = () => ({ clientStage: 'En attente réponse transporteur', history: [], resent: 0 });

test('Suivi client (RC, SAV) : étape, montants, facture', () => {
  const r = base();
  const err = applyClientFollowup(
    r,
    {
      clientStage: 'PAD',
      followUp: 'Rappeler',
      resent: '12.345',
      fees: 5,
      invoice: 'F-1',
      recovered: 0,
    },
    stages,
    'Claire',
    '2026-12-04T10:00:00Z',
  );
  assert.equal(err, '');
  assert.equal(r.clientStage, 'PAD');
  assert.equal(r.resent, 12.35);
  assert.equal(r.fees, 5);
  assert.equal(r.invoice, 'F-1');
  assert.equal(r.history.at(-1).text, 'Suivi client : PAD');
  // Même étape : une seule ligne « Informations mises à jour » pour des enregistrements rapprochés
  applyClientFollowup(r, { clientStage: 'PAD', fees: 6 }, stages, 'Claire', '2026-12-04T10:01:00Z');
  applyClientFollowup(r, { clientStage: 'PAD', fees: 7 }, stages, 'Claire', '2026-12-04T10:02:00Z');
  assert.equal(r.history.length, 2);
  assert.equal(r.fees, 7);
  // Champ absent : inchangé
  assert.equal(r.invoice, 'F-1');
  // Étape finale : date de solution client posée
  applyClientFollowup(
    r,
    { clientStage: 'Solution apportée' },
    stages,
    'Claire',
    '2026-12-04T11:00:00Z',
  );
  assert.equal(r.clientSolvedAt, '2026-12-04T11:00:00Z');
});

test('Suivi client : refus d’une étape inconnue ou d’un montant négatif', () => {
  assert.equal(
    applyClientFollowup(base(), { clientStage: 'Inventée' }, stages, 'C', 'x'),
    'Étape client invalide.',
  );
  const r = base();
  assert.equal(
    applyClientFollowup(r, { clientStage: 'PAD', fees: -1 }, stages, 'C', '2026-12-04T10:00:00Z'),
    'Montant invalide',
  );
  // Rien n'a changé
  assert.equal(r.clientStage, 'En attente réponse transporteur');
});
