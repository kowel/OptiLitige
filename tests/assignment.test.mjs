import test from 'node:test';
import assert from 'node:assert/strict';
import { inQueueOf, initialAssignment, treatersOf } from '../app/assignment.mjs';
import { buildMyDay } from '../app/my-day.mjs';
import { buildAlerts } from '../app/alerts.mjs';

const NOW = '2026-12-23T10:00:00.000Z';
const members = [
  { email: 'rc@x.fr', role: 'RC' },
  { email: 'sav@x.fr', role: 'SAV' },
  { email: 'lydia@x.fr', role: 'Service Litige' },
  { email: 'paul@x.fr', role: 'Service Litige' },
  { email: 'chef@x.fr', role: 'Responsable' },
];
const treaters = treatersOf(members);

test('création : attribué au créateur, sans notification', () => {
  assert.deepEqual(initialAssignment('rc@x.fr', undefined, NOW), { assignee: 'rc@x.fr' });
  assert.deepEqual(initialAssignment('rc@x.fr', '', NOW), { assignee: 'rc@x.fr' });
  assert.deepEqual(initialAssignment('rc@x.fr', 'RC@x.fr', NOW), { assignee: 'rc@x.fr' });
});

test('création : autre personne choisie, avec la date qui déclenche sa notification', () => {
  const a = initialAssignment('rc@x.fr', 'sav@x.fr', NOW);
  assert.deepEqual(a, { assignee: 'sav@x.fr', assignedAt: NOW });
  const r = { id: '1', ref: 'L1', status: 'Nouveau', creator: 'rc@x.fr', created: NOW, ...a };
  const n = (email, role) => buildAlerts([r], { email, role }, { now: Date.parse(NOW), treaters });
  assert.equal(n('sav@x.fr', 'SAV').assignments.length, 1);
  assert.equal(n('rc@x.fr', 'RC').assignments.length, 0);
});

test('file du Service Litige : les dossiers attribués à la RC ou à leur créateur y restent', () => {
  const q = (assignee, creator = 'rc@x.fr') =>
    inQueueOf({ assignee, creator }, 'lydia@x.fr', treaters);
  assert.ok(q(''));
  assert.ok(q('rc@x.fr'));
  assert.ok(q('sav@x.fr'));
  assert.ok(q('lydia@x.fr'));
  assert.ok(q('chef@x.fr', 'chef@x.fr')); // créé par un responsable
  assert.ok(!q('paul@x.fr')); // confié à un collègue du service
});

test('Ma journée et réouvertures du Service Litige suivent la même règle', () => {
  const rec = (id, assignee, status) => ({
    id,
    ref: id,
    title: id,
    status,
    assignee,
    creator: 'rc@x.fr',
    created: NOW,
    reopened: status === 'Réouvert' ? [NOW] : [],
  });
  const me = { email: 'lydia@x.fr', name: 'Lydia', role: 'Service Litige' };
  const now = Date.parse(NOW);
  const list = [
    rec('a', 'rc@x.fr', 'Nouveau'),
    rec('b', 'paul@x.fr', 'Nouveau'),
    rec('c', 'rc@x.fr', 'Réouvert'),
    rec('d', 'paul@x.fr', 'Réouvert'),
  ];
  const day = buildMyDay(list, me, { now, treaters });
  assert.deepEqual(
    day.sections.find((s) => s.id === 'new').items.map((i) => i.record.id),
    ['a', 'c'],
  );
  assert.deepEqual(
    buildAlerts(list, me, { now, treaters }).reopened.map((a) => a.record.id),
    ['c'],
  );
});

test('En attente RC : la RC attribuée est prévenue, comme le créateur', () => {
  const r = {
    id: '1',
    ref: 'L1',
    status: 'En attente RC',
    creator: 'rc@x.fr',
    assignee: 'sav@x.fr',
    created: NOW,
  };
  const n = (email, role, x = r) =>
    buildAlerts([x], { email, role }, { now: Date.parse(NOW), treaters }).rc.length;
  assert.equal(n('rc@x.fr', 'RC'), 1);
  assert.equal(n('sav@x.fr', 'SAV'), 1);
  assert.equal(n('lydia@x.fr', 'Service Litige', { ...r, assignee: 'lydia@x.fr' }), 0);
});
