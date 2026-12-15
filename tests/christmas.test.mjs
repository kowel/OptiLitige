import test from 'node:test';
import assert from 'node:assert/strict';
import { daysUntilChristmas, inChristmasSeason, noelEnabled } from '../app/christmas.mjs';

test('saison de Noël : du 1er décembre au 6 janvier', () => {
  assert.equal(inChristmasSeason(new Date(2026, 10, 30)), false);
  assert.equal(inChristmasSeason(new Date(2026, 11, 1)), true);
  assert.equal(inChristmasSeason(new Date(2026, 11, 31)), true);
  assert.equal(inChristmasSeason(new Date(2027, 0, 6)), true);
  assert.equal(inChristmasSeason(new Date(2027, 0, 7)), false);
});

test('décorations : choix enregistré, activées par défaut sauf navigateur piloté', () => {
  const season = { season: true, automated: false };
  assert.equal(noelEnabled(null, season), true);
  assert.equal(noelEnabled('off', season), false);
  assert.equal(noelEnabled(null, { season: true, automated: true }), false);
  assert.equal(noelEnabled('on', { season: true, automated: true }), true);
  assert.equal(noelEnabled('on', { season: false, automated: false }), false);
});

test('compte à rebours jusqu’à Noël', () => {
  assert.equal(daysUntilChristmas(new Date(2026, 11, 15)), 10);
  assert.equal(daysUntilChristmas(new Date(2026, 11, 25)), 0);
  assert.equal(daysUntilChristmas(new Date(2026, 11, 26)), null);
  assert.equal(daysUntilChristmas(new Date(2027, 0, 2)), null);
});
