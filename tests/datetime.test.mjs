import test from 'node:test';
import assert from 'node:assert/strict';
import { dateTime, importInfo } from '../app/datetime.mjs';

test('Date et heure affichées à l’heure de Paris', () => {
  assert.equal(dateTime('2026-11-06T12:34:00.000Z'), '06/11/2026 à 13:34'); // heure d'hiver
  assert.equal(dateTime('2026-07-01T06:05:00.000Z'), '01/07/2026 à 08:05'); // heure d'été
  assert.equal(dateTime('2026-12-31T23:30:00.000Z'), '01/01/2027 à 00:30');
  assert.equal(dateTime(''), '—');
  assert.equal(dateTime('pas une date'), '—');
});

test('Date d’import : champ dédié, sinon ligne d’historique', () => {
  assert.deepEqual(importInfo({ importedAt: '2026-11-06T10:00:00Z', importFile: 'SAV.xlsx' }), {
    date: '2026-11-06T10:00:00Z',
    file: 'SAV.xlsx',
  });
  assert.deepEqual(
    importInfo({
      history: [
        { date: '2025-01-01T00:00:00Z', text: 'Ouverture selon la source Microsoft Lists' },
        {
          date: '2026-10-02T08:15:00Z',
          text: 'Import depuis Litiges 2025.xlsx · statut repris : Résolu',
        },
      ],
    }),
    { date: '2026-10-02T08:15:00Z', file: 'Litiges 2025.xlsx' },
  );
  assert.equal(importInfo({ history: [{ date: 'x', text: 'Dossier créé' }] }), null);
});

test('date seule et âge d’une demande (jours de calendrier, heure de Paris)', async () => {
  const { dateOnly, daysSince, ageText } = await import('../app/datetime.mjs');
  assert.equal(dateOnly('2026-12-01T09:27:00Z'), '01/12/2026');
  const now = new Date('2026-12-17T10:00:00Z');
  assert.equal(daysSince('2026-12-01T09:27:00Z', now), 16);
  assert.equal(daysSince('2026-12-17T07:00:00Z', now), 0);
  // 0 h 30 à Paris le jour même : aujourd'hui ; 23 h 30 à Paris la veille : hier (moins de 24 h)
  assert.equal(daysSince('2026-12-16T23:30:00Z', new Date('2026-12-17T08:00:00Z')), 0);
  assert.equal(daysSince('2026-12-16T22:30:00Z', new Date('2026-12-17T08:00:00Z')), 1);
  assert.equal(daysSince('n’importe quoi', now), null);
  assert.equal(ageText(0), 'aujourd’hui');
  assert.equal(ageText(1), 'hier');
  assert.equal(ageText(16), 'il y a 16 jours');
});
