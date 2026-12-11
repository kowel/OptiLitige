import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formBts, joinBts, splitBts } from '../app/bt-list.mjs';
import { trackingNumbers } from '../app/parcel-tracking.mjs';

test('Plusieurs BT : saisis un par un, enregistrés séparés par des virgules, sans doublon', () => {
  assert.equal(
    joinBts(['6A123456789', ' ', '6A987654321', '6a123456789']),
    '6A123456789, 6A987654321',
  );
  assert.deepEqual(splitBts('XY12345678; ZZ87654321\nXY12345678'), ['XY12345678', 'ZZ87654321']);
  assert.equal(joinBts([]), '');
});

test('Formulaire de création : un seul envoi ou plusieurs envois', () => {
  assert.deepEqual(formBts({ bt: ' 6A123456789 ' }), { bt: '6A123456789', btOther: '' });
  assert.deepEqual(
    formBts({
      multiBt: true,
      bt: 'ignoré',
      btList: ['6A111111111', '6A222222222'],
      btOtherList: ['6A333333333', ''],
    }),
    { bt: '6A111111111, 6A222222222', btOther: '6A333333333' },
  );
});

test('Les BT concernés restent suivis un par un (suivi des colis)', () => {
  const { bt } = formBts({ multiBt: true, btList: ['6A111111111', '6A222222222'] });
  assert.deepEqual(trackingNumbers(bt), ['6A111111111', '6A222222222']);
});
