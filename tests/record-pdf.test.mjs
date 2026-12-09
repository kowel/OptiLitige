// Fiche PDF d'un dossier (bouton « Télécharger en PDF ») : même contenu que la fiche imprimée
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { recordSheet, recordPdfName } from '../app/record-sheet.mjs';
import { recordPdf } from '../app/record-pdf.mjs';
import { textWidth } from '../app/report-pdf.mjs';
import { FINAL_CLIENT_STAGES } from '../app/delays.mjs';

const dossier = {
  id: 'r1',
  ref: 'LIT-2026-0001',
  title: 'Colis déclaré livré, non reçu : « écran » abîmé',
  status: 'Pris en charge',
  origin: 'Transport',
  priority: 'Haute',
  created: '2026-12-01T09:00:00Z',
  creator: 'claire@exemple.fr',
  order: 'CMD-1',
  amount: 120,
  brand: 'CYBERTEK',
  bt: 'XN123',
  carrier: 'CHRONOPOST',
  description: 'Ligne 1\nLigne 2 avec un mot-très-long-' + 'x'.repeat(200),
  clientStage: 'Refus',
  comments: [{ id: 'c1', author: 'Claire', date: '2026-12-01T10:00:00Z', text: 'Vu.' }],
  history: Array.from({ length: 120 }, (_, i) => ({
    date: '2026-12-01T10:00:00Z',
    text: 'Étape ' + i + ' du dossier',
    author: 'Claire',
  })),
  attachments: [
    { id: 'a1', name: 'photo.png', size: 2048, author: 'Claire', date: '2026-12-01T10:00:00Z' },
  ],
};

test('fiche : mêmes blocs que l’impression, lignes vides retirées', () => {
  const s = recordSheet(dossier, {
    members: [{ email: 'claire@exemple.fr', name: 'Claire Durand' }],
    editor: 'Nadia',
    now: new Date('2026-12-09T09:00:00Z'),
  });
  assert.deepEqual(
    s.groups.map((g) => g.title),
    ['Dossier', 'Commande et produit', 'Transporteur', 'Résultat'],
  );
  assert.ok(s.groups[0].rows.some(([l, v]) => l === 'Créé par' && v === 'Claire Durand'));
  assert.ok(!s.groups[2].rows.some(([l]) => l === 'Réf. réclamation'));
  assert.equal(s.photos.length, 1);
  assert.match(s.photos[0].url, /att=a1/);
  assert.equal(s.history.length, 120);
  assert.equal(recordPdfName({ ref: 'LIT-1', title: 'A/B : c?' }), 'LIT-1 - A B c.pdf');
});

test('PDF : fichier valide, plusieurs pages, photos et logo intégrés', () => {
  const s = recordSheet(dossier, { editor: 'Nadia' });
  const jpeg = { bytes: new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), w: 40, h: 30 };
  const bytes = recordPdf(s, { logo: jpeg, photos: [{ ...jpeg, name: 'photo.png' }] });
  const raw = Buffer.from(bytes).toString('latin1');
  assert.ok(raw.startsWith('%PDF-1.4'));
  assert.ok(raw.trimEnd().endsWith('%%EOF'));
  const pages = Number(/\/Type \/Pages \/Kids \[[^\]]*\] \/Count (\d+)/.exec(raw)[1]);
  assert.ok(pages >= 3, 'chronologie longue sur plusieurs pages : ' + pages);
  assert.match(raw, /Page 1 \/ \d+/);
  assert.match(raw, /\/Logo \d+ 0 R/);
  assert.match(raw, /\/Ph0 \d+ 0 R/);
  assert.match(raw, /\(LIT-2026-0001\) Tj/);
  // Positions de la table xref justes : chaque objet commence là où elle l'indique
  const xref = Number(/startxref\n(\d+)/.exec(raw)[1]);
  const offsets = raw
    .slice(xref)
    .match(/^\d{10} 00000 n $/gm)
    .map((l) => Number(l.slice(0, 10)));
  offsets.forEach((o, i) => assert.ok(raw.startsWith(i + 1 + ' 0 obj', o), 'objet ' + (i + 1)));
});

test('largeurs exactes de Helvetica (alignement à droite)', () => {
  assert.equal(textWidth('A', 1000), 667);
  assert.equal(textWidth('A', 1000, true), 722);
  assert.equal(textWidth('é', 1000), textWidth('e', 1000));
  assert.ok(Math.abs(textWidth('€', 10) - 5.56) < 1e-9);
});

test('suivi client : « Refus » est une réponse finale', () => {
  assert.ok(FINAL_CLIENT_STAGES.includes('Refus'));
});
