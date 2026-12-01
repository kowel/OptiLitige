import test from 'node:test';
import assert from 'node:assert/strict';
import { carrierCostOf, carrierCostStats, carrierFault } from '../app/carrier-cost.mjs';

const lost = {
  id: 'a',
  ref: 'IMP-1',
  origin: 'Transport',
  carrier: 'CHRONOPOST',
  disputeValue: 3000,
  creditIssued: true,
  credit: 3000,
  compensation: 250,
};

test('PC de 3 000 € perdu, indemnisé 250 € au forfait : 2 750 € à notre charge', () => {
  assert.deepEqual(carrierCostOf(lost), {
    refunded: 3000,
    other: 0,
    compensated: 250,
    recovered: 0,
    netLoss: 2750,
    value: 3000,
  });
});

test('Périmètre : faute du transporteur uniquement', () => {
  assert.equal(carrierFault(lost), true);
  assert.equal(carrierFault({ ...lost, origin: 'Interne' }), false);
  assert.equal(carrierFault({ ...lost, imputation: 'Interne' }), false);
  assert.equal(carrierFault({ ...lost, imputation: 'Autre' }), false);
  assert.equal(
    carrierFault({ ...lost, carrierDecision: 'Ne concerne pas le transporteur' }),
    false,
  );
});

test('Par transporteur : remboursé, indemnisé, reste à charge, couverture, plus gros écarts', () => {
  const records = [
    lost,
    // Avoir émis par le circuit des demandes, sans indemnisation
    {
      id: 'b',
      ref: 'IMP-2',
      origin: 'Transport',
      carrier: 'CHRONOPOST',
      credits: [{ status: 'issued', amount: 100, approvedAmount: 80 }],
    },
    // Indemnisé sans avoir (produit renvoyé) : hors couverture, pas de « gain »
    { id: 'c', ref: 'IMP-3', origin: 'Transport', carrier: 'TNT', compensation: 90 },
    // Indemnisation supérieure à l'avoir : reste à charge nul, jamais négatif
    {
      id: 'd',
      ref: 'IMP-4',
      origin: 'Transport',
      carrier: 'TNT',
      creditIssued: true,
      credit: 50,
      compensation: 70,
    },
    // Faute interne : exclu
    {
      id: 'e',
      origin: 'Transport',
      carrier: 'TNT',
      imputation: 'Interne',
      creditIssued: true,
      credit: 999,
    },
  ];
  const { rows, total, top } = carrierCostStats(records);
  assert.deepEqual(
    rows.map((r) => r.key),
    ['CHRONOPOST', 'TNT'],
  );
  const chrono = rows[0];
  assert.equal(chrono.dossiers, 2);
  assert.equal(chrono.refunded, 3080);
  assert.equal(chrono.covered, 250);
  assert.equal(chrono.netLoss, 2830);
  assert.equal(chrono.coverageRate, 8);
  assert.equal(chrono.avgCompensation, 250);
  const tnt = rows[1];
  assert.equal(tnt.dossiers, 2);
  assert.equal(tnt.refunded, 50);
  assert.equal(tnt.compensated, 160);
  assert.equal(tnt.covered, 70);
  assert.equal(tnt.netLoss, 0);
  assert.equal(total.dossiers, 4);
  assert.equal(total.netLoss, 2830);
  assert.deepEqual(
    top.map((t) => t.record.ref),
    ['IMP-1', 'IMP-2'],
  );
});

test('coût transporteur : la valeur récupérée (produit revenu, revendable) est déduite', () => {
  // Retard, le client abandonne, le colis revient, client remboursé 1 000 €, pas d'indemnisation
  const back = {
    origin: 'Transport',
    carrier: 'DPD',
    imputation: 'Transporteur',
    creditIssued: true,
    credit: 1000,
    compensation: 0,
    recovered: 1000,
  };
  assert.deepEqual(carrierCostOf(back), {
    refunded: 1000,
    other: 0,
    compensated: 0,
    recovered: 1000,
    netLoss: 0,
    value: 0,
  });
  // Revenu abîmé : seule la part récupérée est déduite
  assert.equal(carrierCostOf({ ...back, recovered: 600, compensation: 100 }).netLoss, 300);
  const { total } = carrierCostStats([back, { ...back, recovered: 0 }]);
  assert.equal(total.recovered, 1000);
  assert.equal(total.netLoss, 1000);
});

test('coût transporteur : produit renvoyé et frais comptés dans le reste à charge', () => {
  const r = {
    origin: 'Transport',
    carrier: 'DPD',
    imputation: 'Transporteur',
    resent: 79.9,
    fees: 6.5,
    recovered: 49.9,
    compensation: 0,
  };
  assert.equal(carrierCostOf(r).other, 86.4);
  assert.equal(carrierCostOf(r).netLoss, 36.5);
  assert.equal(carrierCostStats([r]).total.other, 86.4);
});

test('livrés sans réserve : comptés à part, avec les refus et le reste à charge', () => {
  const base = {
    origin: 'Transport',
    imputation: 'Transporteur',
    carrier: 'TNT',
    creditIssued: true,
  };
  const { total, rows } = carrierCostStats([
    { ...base, noReserve: true, credit: 300, carrierDecision: 'Refusé' },
    { ...base, noReserve: true, credit: 200, carrierDecision: 'Partiel', compensation: 50 },
    { ...base, credit: 100, carrierDecision: 'Accepté', compensation: 100 },
    // Faute interne : hors du coût transporteur, même sans réserve
    { ...base, imputation: 'Interne', noReserve: true, credit: 999 },
  ]);
  assert.equal(total.noReserve, 2);
  assert.equal(total.noReserveRefused, 1);
  assert.equal(total.noReserveLoss, 450);
  assert.equal(rows[0].noReserve, 2);
});
