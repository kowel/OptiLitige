import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { BULLE_HASH, bulleEnabled, bulleInput } from '../app/bulle.mjs';

const hash = (email) => createHash('sha256').update(bulleInput(email)).digest('hex');

test('thème Bulle : réservé à une adresse (empreinte seulement, pas l’adresse en clair)', () => {
  assert.match(BULLE_HASH, /^[0-9a-f]{64}$/);
  assert.notEqual(hash('quelqu.un@exemple.fr'), BULLE_HASH);
  // Majuscules et espaces ne changent pas l'empreinte
  assert.equal(hash('  Test@Exemple.FR '), hash('test@exemple.fr'));
});

test('thème Bulle : affiché seulement pour elle, choix respecté, rien en test automatique', () => {
  assert.equal(bulleEnabled(null, { owner: false, automated: false }), false);
  assert.equal(bulleEnabled('on', { owner: false, automated: false }), false);
  assert.equal(bulleEnabled(null, { owner: true, automated: false }), true);
  assert.equal(bulleEnabled('off', { owner: true, automated: false }), false);
  assert.equal(bulleEnabled(null, { owner: true, automated: true }), false);
  assert.equal(bulleEnabled('demo', { owner: false, automated: true }), true);
});
