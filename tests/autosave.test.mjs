import test from 'node:test';
import assert from 'node:assert/strict';
import { autosaveBlock, pushInfoLine, INFO_LINE } from '../app/autosave.mjs';

test('Enregistrement automatique : jamais pour la clôture ni la réouverture', () => {
  const ok = { canEdit: true, from: 'Pris en charge', to: 'Pris en charge', valid: true };
  assert.equal(autosaveBlock(ok), '');
  assert.equal(autosaveBlock({ ...ok, to: 'En attente RC' }), '');
  assert.match(autosaveBlock({ ...ok, to: 'Résolu' }), /Clôture/);
  assert.match(autosaveBlock({ ...ok, from: 'Résolu', to: 'Réouvert' }), /Réouverture/);
  // Dossier déjà résolu : compléter ses champs reste automatique
  assert.equal(autosaveBlock({ ...ok, from: 'Résolu', to: 'Résolu' }), '');
  assert.match(autosaveBlock({ ...ok, valid: false }), /obligatoires/);
  assert.match(autosaveBlock({ ...ok, stale: true }), /collègue/);
  assert.match(autosaveBlock({ ...ok, canEdit: false }), /manuel/);
  // RC et SAV : le volet Côté client s'enregistre seul, quel que soit le statut choisi
  assert.equal(autosaveBlock({ ...ok, canEdit: false, clientOnly: true, to: 'Réouvert' }), '');
  assert.match(
    autosaveBlock({ ...ok, canEdit: false, clientOnly: true, valid: false }),
    /obligatoires/,
  );
});

test('Historique : enregistrements rapprochés d’un même agent sur une seule ligne', () => {
  const h = [];
  pushInfoLine(h, 'Lydia', '2026-12-04T10:00:00Z');
  pushInfoLine(h, 'Lydia', '2026-12-04T10:05:00Z');
  assert.deepEqual(h, [{ date: '2026-12-04T10:05:00Z', text: INFO_LINE, author: 'Lydia' }]);
  pushInfoLine(h, 'Matthieu', '2026-12-04T10:06:00Z');
  pushInfoLine(h, 'Matthieu', '2026-12-04T10:30:00Z');
  assert.equal(h.length, 3);
  // Une autre ligne entre-temps (changement de statut…) : nouvelle ligne
  h.push({ date: '2026-12-04T10:31:00Z', text: 'Nouveau → Pris en charge', author: 'Matthieu' });
  pushInfoLine(h, 'Matthieu', '2026-12-04T10:32:00Z');
  assert.equal(h.length, 5);
});
