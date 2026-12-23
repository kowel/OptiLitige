import test from 'node:test';
import assert from 'node:assert/strict';
import { lastFraudFlag, matchesFraud, setFraudFlag } from '../app/fraud-flag.mjs';
import { countAdvanced, matchesAdvanced, normalizeViews } from '../app/advanced-filters.mjs';
import { describeAnalytics, filterAnalytics } from '../app/analytics-filters.mjs';
import { buildReport } from '../app/reports.mjs';

const agent = (role) => ({ name: 'Agent ' + role, email: 'Agent@Exemple.fr', role });

test('repère posé et retiré par tous les services, dossier résolu compris', () => {
  for (const role of ['RC', 'SAV', 'Service Litige', 'Responsable', 'Admin']) {
    const r = { status: 'Résolu', history: [] };
    assert.equal(setFraudFlag(r, true, agent(role), '2026-12-23T09:00:00Z'), null, role);
    assert.equal(r.fraudSuspected, true);
    assert.equal(lastFraudFlag(r).name, 'Agent ' + role);
    // Déjà posé : rien de plus dans le journal ; jamais dans l'historique (imprimé dans la fiche)
    setFraudFlag(r, true, agent(role), '2026-12-23T10:00:00Z');
    assert.equal(r.fraudLog.length, 1);
    assert.equal(r.history.length, 0);
    assert.equal(setFraudFlag(r, false, agent(role), '2026-12-23T11:00:00Z'), null);
    assert.equal(r.fraudSuspected, false);
    assert.equal(r.fraudLog.length, 2);
  }
  const r = {};
  assert.ok(setFraudFlag(r, true, agent('Désactivé'), '2026-12-23T09:00:00Z'));
  assert.equal(r.fraudSuspected, undefined);
});

test('filtre dans la liste, les analyses et les rapports', () => {
  const rows = [
    { id: 'a', created: '2026-12-02T10:00:00Z', fraudSuspected: true },
    { id: 'b', created: '2026-12-02T10:00:00Z', fraudSuspected: false },
    { id: 'c', created: '2026-12-02T10:00:00Z' },
  ];
  const ids = (l) => l.map((r) => r.id).join('');
  for (const [filter, expected] of [
    ['', 'abc'],
    ['yes', 'a'],
    ['no', 'bc'],
  ]) {
    assert.equal(ids(rows.filter((r) => matchesFraud(r, filter))), expected);
    assert.equal(ids(rows.filter((r) => matchesAdvanced(r, { fraud: filter }))), expected);
    assert.equal(ids(filterAnalytics(rows, { fraud: filter })), expected);
  }
  assert.equal(countAdvanced({ fraud: 'yes' }), 1);
  assert.deepEqual(describeAnalytics({ fraud: 'yes' }), ['Suspicion de fraude : Avec suspicion']);
  const period = { start: '2026-12-01', end: '2026-12-31', key: '2026-12', kind: 'monthly' };
  assert.deepEqual(buildReport(rows, period, { fraud: 'no' }).filters, [
    'Suspicion de fraude : sans suspicion',
  ]);
  // Vue enregistrée : le filtre est gardé ; une ancienne vue sans lui reste valable
  const { views } = normalizeViews([
    { name: 'Fraudes', filters: { adv: { fraud: 'yes' } } },
    { name: 'Ancienne', filters: { adv: { brand: 'GROSBILL' } } },
  ]);
  assert.equal(views[0].filters.adv.fraud, 'yes');
  assert.equal(views[1].filters.adv.fraud, '');
});
