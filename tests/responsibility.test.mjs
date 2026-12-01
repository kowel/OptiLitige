import test from 'node:test';
import assert from 'node:assert/strict';
import {
  backfillFault,
  costOf,
  faultChange,
  faultKey,
  faultLabel,
  indemnityInfo,
  parseFault,
  payInfo,
  responsibilityChecks,
} from '../app/responsibility.mjs';

const base = { origin: 'Transport', status: 'Pris en charge' };

test('faute : valeur, libellé et décomposition', () => {
  assert.equal(
    faultKey({ imputation: 'Interne', faultDetail: 'Atelier / montage' }),
    'Interne|Atelier / montage',
  );
  assert.equal(
    faultLabel({ imputation: 'Autre', faultDetail: 'Client' }),
    'Le client (erreur, fraude, livraison conforme, pas de réserves client)',
  );
  assert.deepEqual(parseFault('Transporteur|'), { imputation: 'Transporteur', faultDetail: '' });
  assert.deepEqual(parseFault(''), { imputation: '', faultDetail: '' });
  assert.equal(parseFault('Autre|Inconnu'), null);
  assert.equal(parseFault('Personne|'), null);
});

test('coût : donné au client − indemnisation − récupéré, jamais négatif', () => {
  const c = costOf({
    ...base,
    creditIssued: true,
    credit: 1000,
    resent: 0,
    fees: 9.9,
    compensation: 0,
    recovered: 1000,
  });
  assert.deepEqual([c.given, c.loss], [1009.9, 9.9]);
  assert.equal(
    costOf({ ...base, credits: [{ status: 'issued', amount: 640 }], compensation: 200 }).loss,
    440,
  );
  assert.equal(costOf({ ...base, creditIssued: true, credit: 100, compensation: 300 }).loss, 0);
  // Litige interne : aucune indemnisation transporteur comptée
  assert.equal(
    costOf({ origin: 'Interne', resent: 79.9, fees: 6.5, recovered: 49.9, compensation: 50 }).loss,
    36.5,
  );
});

test('qui paie : les cas types', () => {
  assert.equal(payInfo({ ...base }).title, 'À déterminer');
  assert.equal(
    payInfo({
      ...base,
      imputation: 'Transporteur',
      creditIssued: true,
      credit: 640,
      compensation: 200,
      carrierDecision: 'Partiel',
    }).title,
    'Le transporteur en partie',
  );
  assert.match(
    payInfo({
      ...base,
      imputation: 'Transporteur',
      creditIssued: true,
      credit: 450,
      carrierDecision: 'Refusé',
    }).text,
    /refuse/,
  );
  assert.equal(
    payInfo({
      ...base,
      imputation: 'Transporteur',
      carrierDecision: 'Refusé',
      carrierProof: true,
      creditIssued: true,
      credit: 5,
    }).title,
    'À revoir',
  );
  assert.equal(
    payInfo({ ...base, imputation: 'Interne', faultDetail: 'Préparation / logistique' }).title,
    'Aucun coût pour l’instant',
  );
  assert.equal(payInfo({ ...base, imputation: 'Autre', faultDetail: 'Client' }).title, 'Personne');
  assert.match(
    payInfo({
      ...base,
      imputation: 'Autre',
      faultDetail: 'Client',
      faultState: 'etablie',
      creditIssued: true,
      credit: 300,
    }).text,
    /Faute du client établie.*300/,
  );
  assert.equal(payInfo({ origin: 'Interne', imputation: 'Transporteur' }).title, 'À corriger');
  assert.match(
    payInfo({ ...base, imputation: 'Transporteur', compensation: 200 }).text,
    /déjà versé/,
  );
});

test('indemnisation : chaque étape de la réclamation', () => {
  const t = { ...base, imputation: 'Transporteur', claimed: 549 };
  assert.equal(indemnityInfo({ origin: 'Interne' }).title, 'Sans objet');
  assert.equal(indemnityInfo(t).title, 'À réclamer');
  assert.equal(indemnityInfo({ ...t, carrierDecision: 'Accepté' }).title, 'Date d’envoi manquante');
  assert.match(indemnityInfo({ ...t, carrierSentAt: '2025-11-17' }).title, /^Attendue/);
  assert.equal(
    indemnityInfo({ ...t, carrierSentAt: '2025-11-17', carrierReplyAt: '2025-11-27' }).title,
    'Réponse reçue, décision à noter',
  );
  assert.equal(
    indemnityInfo({ ...t, carrierSentAt: 'x', carrierDecision: 'Refusé' }).title,
    'Refusée',
  );
  assert.match(
    indemnityInfo({ ...t, carrierSentAt: 'x', carrierDecision: 'Refusé', compensation: 20 }).title,
    /mais/,
  );
  assert.equal(
    indemnityInfo({ ...t, carrierSentAt: 'x', carrierDecision: 'Refusé', carrierProof: true })
      .title,
    'Refusée, preuve fournie',
  );
  assert.match(
    indemnityInfo({ ...t, carrierSentAt: 'x', carrierDecision: 'Partiel' }).title,
    /versement à saisir/,
  );
  assert.match(
    indemnityInfo({ ...t, carrierSentAt: 'x', carrierDecision: 'Partiel', compensation: 200 })
      .title,
    /Reçue/,
  );
  // Faute passée au client après l'envoi : réclamation close, versement déjà reçu signalé
  const fraud = {
    ...base,
    imputation: 'Autre',
    faultDetail: 'Client',
    carrierSentAt: '2025-11-17',
    compensation: 50,
  };
  assert.equal(indemnityInfo(fraud).title, 'Plus rien à attendre');
  assert.match(indemnityInfo(fraud).text, /rembourser/);
  assert.equal(indemnityInfo({ ...base, carrierSentAt: 'x' }).title, 'Réclamation en cours');
});

test('points à vérifier', () => {
  assert.equal(
    responsibilityChecks({ imputation: 'Transporteur', outcome: 'Livraison conforme' }).length,
    1,
  );
  assert.equal(responsibilityChecks({ imputation: 'Interne', outcome: 'Colis perdu' }).length, 1);
  // Plus de repère « présumée » ni « sans justificatif » (retirés de l'écran le 01/12/2026)
  assert.deepEqual(
    responsibilityChecks({ imputation: 'Autre', status: 'Résolu', faultState: 'presumee' }),
    [],
  );
  assert.deepEqual(responsibilityChecks({ imputation: 'Autre', faultState: 'etablie' }), []);
  assert.match(
    responsibilityChecks({ imputation: 'Transporteur', outcome: 'Fraude étiquette' })[0],
    /non fondé/i,
  );
  assert.match(
    responsibilityChecks({
      ...base,
      imputation: 'Transporteur',
      status: 'Résolu',
      faultState: 'etablie',
      faultProof: 'x',
      carrierSentAt: 'x',
    })[0],
    /réponse du transporteur est attendue/,
  );
  assert.deepEqual(
    responsibilityChecks({
      imputation: 'Transporteur',
      outcome: 'Colis perdu',
      faultState: 'etablie',
      faultProof: 'Réponse TNT',
    }),
    [],
  );
});

test('historique : une ligne seulement quand la faute change', () => {
  const m = { email: 'A@ex.fr', name: 'Agent' };
  assert.equal(
    faultChange({ imputation: 'Transporteur' }, { imputation: 'Transporteur' }, m, 'n'),
    null,
  );
  const line = faultChange(
    { imputation: 'Transporteur' },
    {
      imputation: 'Autre',
      faultDetail: 'Client',
      faultState: 'etablie',
      faultProof: 'Attestation',
    },
    m,
    '2025-11-27',
  );
  assert.deepEqual(line, {
    date: '2025-11-27',
    by: 'a@ex.fr',
    name: 'Agent',
    fault: 'Le client (erreur, fraude, livraison conforme, pas de réserves client)',
    state: 'Établie',
    proof: 'Attestation',
  });
});

test('reprise des dossiers existants', () => {
  assert.equal(backfillFault({ status: 'Résolu' }), null);
  assert.equal(backfillFault({ imputation: 'Interne', faultState: 'presumee' }), null);
  assert.deepEqual(backfillFault({ imputation: 'Transporteur', status: 'Résolu' }), {
    faultDetail: '',
    faultState: 'etablie',
    faultProof: 'Imputation reprise de la clôture du dossier',
  });
  assert.equal(
    backfillFault({ imputation: 'Interne', outcome: 'Montage', status: 'Résolu' }).faultDetail,
    'Atelier / montage',
  );
  assert.equal(
    backfillFault({
      imputation: 'Interne',
      outcome: 'Colis perdu',
      credits: [{ imputation: 'Fournisseur / fabricant' }],
    }).faultDetail,
    'Produit défectueux',
  );
  assert.equal(
    backfillFault({ imputation: 'Autre', outcome: 'Fraude étiquette', status: 'Résolu' })
      .faultDetail,
    'Client',
  );
  assert.equal(backfillFault({ imputation: 'Autre', outcome: 'Colis perdu' }).faultDetail, 'Tiers');
  assert.deepEqual(
    backfillFault({ imputation: 'Autre', outcome: 'Colis perdu', status: 'Pris en charge' })
      .faultState,
    'presumee',
  );
});

test('indemnisation attendue : date de réponse vide signalée sans tiret', () => {
  const r = { origin: 'Transport', imputation: 'Transporteur', carrierSentAt: '2025-11-26' };
  assert.match(indemnityInfo(r).text, /date de réponse attendue à renseigner/);
  assert.doesNotMatch(indemnityInfo(r).text, /—/);
});

test('clôture : RC et SAV peuvent clôturer, seulement vers « Résolu »', async () => {
  const { closesAsOther, closesDisputes } = await import('../app/roles.mjs');
  for (const role of ['RC', 'SAV', 'Service Litige', 'Responsable', 'Admin'])
    assert.equal(closesDisputes(role), true, role);
  assert.equal(closesDisputes('Désactivé'), false);
  assert.equal(closesAsOther('RC', 'Pris en charge', 'Résolu'), true);
  assert.equal(closesAsOther('SAV', 'Réouvert', 'Résolu'), true);
  assert.equal(closesAsOther('SAV', 'En attente RC', 'Résolu'), true);
  // Pas un autre changement, pas depuis « Nouveau » ni un dossier déjà résolu
  assert.equal(closesAsOther('RC', 'Pris en charge', 'En attente RC'), false);
  assert.equal(closesAsOther('RC', 'Nouveau', 'Résolu'), false);
  assert.equal(closesAsOther('RC', 'Résolu', 'Résolu'), false);
  // Le Service Litige passe par le traitement complet
  assert.equal(closesAsOther('Service Litige', 'Pris en charge', 'Résolu'), false);
  assert.equal(closesAsOther('Désactivé', 'Pris en charge', 'Résolu'), false);
});
