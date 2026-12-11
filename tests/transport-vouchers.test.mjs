import test from 'node:test';
import assert from 'node:assert/strict';
import { applyVoucherAction, voucherStats } from '../app/transport-vouchers.mjs';

const litige = { name: 'Lydia', email: 'lydia@exemple.fr', role: 'Service Litige' };
const rc = { name: 'Rémi', email: 'remi@exemple.fr', role: 'RC' };
const sav = { name: 'Sam', email: 'sam@exemple.fr', role: 'SAV' };
let n = 0;
const id = () => 'b' + ++n;

test('ajout de plusieurs bons, puis retrait', () => {
  const r = { history: [] };
  const res = applyVoucherAction(
    r,
    { action: 'voucher-add', numbers: [' BT 123 ', '', 'BT-456', 'BT 123'] },
    litige,
    '2026-12-01T10:00:00Z',
    id,
  );
  assert.equal(res.error, undefined);
  assert.deepEqual(
    r.transportVouchers.map((v) => v.number),
    ['BT 123', 'BT-456'],
  );
  assert.equal(r.transportVouchers[0].author, 'Lydia');
  assert.match(r.history.at(-1).text, /Bons de transport ajoutés : BT 123, BT-456/);
  // Déjà noté (sans tenir compte des majuscules)
  assert.match(
    applyVoucherAction(r, { action: 'voucher-add', numbers: ['bt-456'] }, litige, 'x', id).error,
    /Déjà noté/,
  );
  const del = applyVoucherAction(
    r,
    { action: 'voucher-delete', voucherId: r.transportVouchers[0].id },
    litige,
    'y',
    id,
  );
  assert.equal(del.error, undefined);
  assert.deepEqual(
    r.transportVouchers.map((v) => v.number),
    ['BT-456'],
  );
  assert.match(r.history.at(-1).text, /retiré : BT 123/);
});

test('RC et SAV notent des bons et ne retirent que les leurs', () => {
  const r = { history: [] };
  assert.equal(
    applyVoucherAction(r, { action: 'voucher-add', numbers: ['RC-1'] }, rc, 'x', id).error,
    undefined,
  );
  assert.equal(
    applyVoucherAction(r, { action: 'voucher-add', numbers: ['SAV-1'] }, sav, 'x', id).error,
    undefined,
  );
  assert.equal(
    applyVoucherAction(r, { action: 'voucher-add', numbers: ['LIT-1'] }, litige, 'x', id).error,
    undefined,
  );
  const [rc1, sav1, lit1] = r.transportVouchers;
  assert.equal(rc1.author, 'Rémi');
  // Le RC ne retire ni le bon du SAV ni celui du service litige
  for (const v of [sav1, lit1])
    assert.equal(
      applyVoucherAction(r, { action: 'voucher-delete', voucherId: v.id }, rc, 'x', id).status,
      403,
    );
  // Il retire le sien (adresse comparée sans tenir compte des majuscules)
  assert.equal(
    applyVoucherAction(
      r,
      { action: 'voucher-delete', voucherId: rc1.id },
      { ...rc, email: 'REMI@exemple.fr' },
      'x',
      id,
    ).error,
    undefined,
  );
  // Le service litige retire celui du SAV
  assert.equal(
    applyVoucherAction(r, { action: 'voucher-delete', voucherId: sav1.id }, litige, 'x', id).error,
    undefined,
  );
  assert.deepEqual(
    r.transportVouchers.map((v) => v.number),
    ['LIT-1'],
  );
});

test('refus : rôle, saisie vide, trop long, introuvable', () => {
  const r = { history: [] };
  assert.equal(
    applyVoucherAction(r, { action: 'voucher-add', numbers: ['A'] }, { ...rc, role: '' }, 'x', id)
      .status,
    403,
  );
  assert.equal(
    applyVoucherAction(r, { action: 'voucher-add', numbers: ['  '] }, litige, 'x', id).status,
    400,
  );
  assert.equal(
    applyVoucherAction(r, { action: 'voucher-add', numbers: 'A' }, litige, 'x', id).status,
    400,
  );
  assert.equal(
    applyVoucherAction(r, { action: 'voucher-add', numbers: ['x'.repeat(61)] }, litige, 'x', id)
      .status,
    400,
  );
  assert.equal(
    applyVoucherAction(r, { action: 'voucher-delete', voucherId: 'zz' }, litige, 'x', id).status,
    404,
  );
  assert.equal(r.transportVouchers, undefined);
});

test('statistique : bons et dossiers concernés', () => {
  assert.deepEqual(
    voucherStats([
      { transportVouchers: [{}, {}] },
      {},
      { transportVouchers: [{}] },
      { transportVouchers: [] },
    ]),
    { count: 3, dossiers: 2 },
  );
});
