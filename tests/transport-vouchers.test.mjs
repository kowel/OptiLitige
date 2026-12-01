import test from 'node:test';
import assert from 'node:assert/strict';
import { applyVoucherAction, voucherStats } from '../app/transport-vouchers.mjs';

const litige = { name: 'Lydia', email: 'lydia@exemple.fr', role: 'Service Litige' };
const rc = { name: 'Rémi', email: 'remi@exemple.fr', role: 'RC' };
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

test('refus : rôle, saisie vide, trop long, introuvable', () => {
  const r = { history: [] };
  assert.equal(
    applyVoucherAction(r, { action: 'voucher-add', numbers: ['A'] }, rc, 'x', id).status,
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
