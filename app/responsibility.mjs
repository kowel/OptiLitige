// Responsabilité d'un litige : qui est en faute (présumée puis établie, avec justificatif), qui
// paie, quelle indemnisation attendre du transporteur, et ce qui ne colle pas dans le dossier.
// Partagé par la fiche (bloc « Responsabilité », bilan), l'API (historique) et les tests.
//
// La faute = imputation (Interne / Transporteur / Autre, champ historique utilisé partout dans
// l'outil : statistiques, rapports, coût transporteur) + précision (faultDetail) :
//   Interne → préparation / logistique, atelier / montage, produit défectueux, commande / site ;
//   Autre   → client (erreur, fraude, livraison conforme, pas de réserves client), tiers (point relais…), geste commercial.

/** Choix « Qui est en faute ? » : valeur « imputation|précision » */
export const FAULT_OPTIONS = [
  ['', 'À déterminer'],
  ['Transporteur|', 'Le transporteur'],
  ['Interne|Préparation / logistique', 'Nous · préparation, logistique'],
  ['Interne|Atelier / montage', 'Nous · atelier, montage'],
  ['Interne|Produit défectueux', 'Nous · produit défectueux'],
  ['Interne|Commande / site', 'Nous · commande, site'],
  ['Interne|', 'Nous (sans précision)'],
  ['Autre|Client', 'Le client (erreur, fraude, livraison conforme, pas de réserves client)'],
  ['Autre|Tiers', 'Un tiers (point relais, autre)'],
  ['Autre|Geste commercial', 'Personne · geste commercial'],
];
export const FAULT_DETAILS = {
  Interne: [
    'Préparation / logistique',
    'Atelier / montage',
    'Produit défectueux',
    'Commande / site',
    '',
  ],
  Autre: ['Client', 'Tiers', 'Geste commercial'],
  Transporteur: [''],
};
export const FAULT_STATES = ['presumee', 'etablie'];

/** Valeur du choix pour un dossier (imputation + précision) */
export const faultKey = (r) => (r?.imputation ? r.imputation + '|' + (r.faultDetail || '') : '');
/** Libellé lisible de la faute */
export function faultLabel(r) {
  const k = faultKey(r);
  return (
    FAULT_OPTIONS.find(([v]) => v === k)?.[1] || (r?.imputation ? r.imputation : 'À déterminer')
  );
}
/** Décompose une valeur « imputation|précision » ; refuse une précision inconnue */
export function parseFault(value) {
  const [imputation = '', detail = ''] = String(value || '').split('|');
  if (!imputation) return { imputation: '', faultDetail: '' };
  if (!FAULT_DETAILS[imputation]) return null;
  return FAULT_DETAILS[imputation].includes(detail) ? { imputation, faultDetail: detail } : null;
}

// Résultats qui veulent dire « non avéré » (même règle que app/treatment-rules.mjs)
const notProven = (o) => o === 'Livraison conforme' || /^fraude/i.test(String(o || ''));
// Précision proposée avec l'imputation (l'imputation elle-même : app/treatment-rules.mjs)
const DETAIL_BY_OUTCOME = {
  Inversion: 'Préparation / logistique',
  Logistique: 'Préparation / logistique',
  'Produit d’occasion': 'Préparation / logistique',
  Montage: 'Atelier / montage',
  'Livraison conforme': 'Client',
};
/** Précision proposée pour un résultat ('' si aucune) */
export const detailFor = (outcome) =>
  /^fraude/i.test(String(outcome || '')) ? 'Client' : DETAIL_BY_OUTCOME[outcome] || '';

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const round2 = (v) => Math.round(v * 100) / 100;
const fr = (v) => (v ? String(v).slice(0, 10).split('-').reverse().join('/') : '—');
const eur = (v) =>
  new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(num(v));

/**
 * Montants du dossier : donné au client (avoirs émis ou avoir saisi, produit renvoyé, frais),
 * indemnisation reçue du transporteur, valeur récupérée, reste à notre charge.
 */
export function costOf(r) {
  const issued = (r?.credits || [])
    .filter((c) => c.status === 'issued')
    .reduce((n, c) => n + num(c.approvedAmount ?? c.amount), 0);
  const credit = Math.max(
    r?.creditIssued || String(r?.creditNumber || '').trim() ? num(r.credit) : 0,
    issued,
  );
  const resent = num(r?.resent);
  const fees = num(r?.fees);
  const given = credit + resent + fees;
  // Argent réellement reçu du transporteur : il réduit le coût même si la faute a changé depuis
  const compensated = r?.origin === 'Transport' ? num(r?.compensation) : 0;
  const recovered = num(r?.recovered);
  return {
    credit: round2(credit),
    resent: round2(resent),
    fees: round2(fees),
    given: round2(given),
    compensated: round2(compensated),
    recovered: round2(recovered),
    loss: round2(Math.max(0, given - compensated - recovered)),
  };
}

/** Le transporteur est-il désigné comme fautif sur un litige transport ? */
export const carrierAtFault = (r) => r?.origin === 'Transport' && r?.imputation === 'Transporteur';

/** « Qui paie » : { tone: ok|warn|bad|acc, title, text } */
export function payInfo(r) {
  const c = costOf(r);
  const L = eur(c.loss);
  const zero = c.loss === 0;
  const who = r?.imputation || '';
  const detail = r?.faultDetail || '';
  if (!who)
    return {
      tone: 'bad',
      title: 'À déterminer',
      text: 'Choisissez qui est en faute pour savoir qui doit payer et s’il faut réclamer au transporteur.',
    };
  if (who === 'Transporteur' && r?.origin !== 'Transport')
    return {
      tone: 'bad',
      title: 'À corriger',
      text: 'Le transporteur est désigné, mais le litige est d’origine interne : corrigez l’origine ou la faute.',
    };
  if (who === 'Transporteur') {
    if (r?.carrierDecision === 'Refusé' && r?.carrierProof)
      return {
        tone: 'warn',
        title: 'À revoir',
        text: 'Le transporteur prouve qu’il n’est pas en faute : indiquez qui l’est, le calcul suivra.',
      };
    if (!c.given)
      return {
        tone: 'ok',
        title: 'Aucun coût pour l’instant',
        text: c.compensated
          ? 'Le transporteur a déjà versé ' +
            eur(c.compensated) +
            ' ; rien n’a encore été donné au client.'
          : 'Rien n’a encore été donné au client.',
      };
    if (zero)
      return {
        tone: 'ok',
        title: 'Le transporteur',
        text:
          c.recovered && c.compensated
            ? 'L’indemnisation et le produit récupéré couvrent tout : rien ne reste à notre charge.'
            : c.recovered
              ? 'Le produit récupéré couvre tout : rien ne reste à notre charge.'
              : 'L’indemnisation du transporteur couvre tout : rien ne reste à notre charge.',
      };
    if (r?.carrierDecision === 'Refusé')
      return {
        tone: 'bad',
        title: 'Nous, ' + L,
        text:
          'Faute du transporteur, mais il refuse d’indemniser : ' +
          L +
          ' restent à notre charge (voir s’il faut contester).',
      };
    if (c.compensated > 0)
      return {
        tone: 'warn',
        title: 'Le transporteur en partie',
        text: 'Il a versé ' + eur(c.compensated) + ' ; ' + L + ' restent à notre charge.',
      };
    return {
      tone: 'acc',
      title: 'Le transporteur (attendu)',
      text:
        'Faute du transporteur : il doit nous indemniser. Pour l’instant ' +
        L +
        ' sont avancés par nous.',
    };
  }
  const nothing = (why) => ({
    tone: 'ok',
    title: 'Aucun coût pour l’instant',
    text: why + ' Rien n’a été donné au client pour l’instant.',
  });
  if (who === 'Interne') {
    const what = detail ? ' (' + detail.toLowerCase() + ')' : '';
    return zero
      ? nothing('Faute de notre côté' + what + '.')
      : {
          tone: 'bad',
          title: 'Nous, ' + L,
          text:
            'Faute de notre côté' +
            what +
            ' : le coût reste chez nous, rien à réclamer au transporteur.',
        };
  }
  if (detail === 'Geste commercial')
    return zero
      ? nothing('Geste commercial prévu.')
      : {
          tone: 'warn',
          title: 'Nous, ' + L,
          text: 'Geste commercial : personne n’est en faute, le coût est pour nous.',
        };
  if (detail === 'Client')
    return zero
      ? {
          tone: 'ok',
          title: 'Personne',
          text: 'Le client est à l’origine du litige : aucun remboursement, aucun coût.',
        }
      : {
          tone: 'bad',
          title: 'Nous, ' + L,
          text:
            (r?.faultState === 'etablie'
              ? 'Faute du client établie'
              : 'Le client est à l’origine du litige') +
            ' mais un avoir a déjà été fait : ' +
            L +
            ' perdus. Pensez au contentieux (dépôt de plainte, recouvrement).',
        };
  return zero
    ? nothing('Un tiers est en cause (point relais…).')
    : {
        tone: 'warn',
        title: 'Nous, ' + L,
        text: 'Un tiers est en cause (point relais…) : rien à réclamer au transporteur ; voir avec le tiers.',
      };
}

/** « Indemnisation du transporteur » : { tone: ok|warn|bad|acc|mut, title, text } */
export function indemnityInfo(r) {
  if (r?.origin !== 'Transport')
    return {
      tone: 'mut',
      title: 'Sans objet',
      text: 'Litige d’origine interne : pas de transporteur.',
    };
  const c = costOf(r);
  const dec = r?.carrierDecision || '';
  const sent = !!r?.carrierSentAt;
  const who = r?.imputation || '';
  const claimed = num(r?.claimed);
  const paid = c.compensated
    ? ' Il a pourtant versé ' + eur(c.compensated) + ' : à lui rembourser ?'
    : '';
  if (who === 'Transporteur' && dec === 'Refusé' && r?.carrierProof)
    return {
      tone: 'bad',
      title: 'Refusée, preuve fournie',
      text: 'Le transporteur prouve qu’il n’est pas en faute (fraude, livraison conforme…) : changez la responsabilité.',
    };
  if (!who)
    return sent
      ? {
          tone: 'acc',
          title: 'Réclamation en cours',
          text:
            'Envoyée le ' +
            fr(r.carrierSentAt) +
            ' ; confirmez qui est en faute quand la réponse arrive.',
        }
      : {
          tone: 'warn',
          title: 'À décider',
          text: 'Dépend de la responsabilité : si le transporteur est en faute, il faut lui réclamer.',
        };
  if (who !== 'Transporteur')
    return sent
      ? {
          tone: 'mut',
          title: 'Plus rien à attendre',
          text:
            'Réclamation envoyée le ' +
            fr(r.carrierSentAt) +
            ', close : le transporteur n’est finalement pas en faute' +
            (r?.faultProof ? ' (' + r.faultProof + ')' : '') +
            '.' +
            paid,
        }
      : {
          tone: 'mut',
          title: 'Rien à attendre',
          text:
            (who === 'Interne'
              ? 'Faute de notre côté : on ne réclame rien au transporteur.'
              : 'Le transporteur n’est pas en faute : rien à réclamer.') + paid,
        };
  if (!sent)
    return dec && dec !== 'Ne concerne pas le transporteur'
      ? {
          tone: 'warn',
          title: 'Date d’envoi manquante',
          text: 'Une décision du transporteur est notée, mais la date d’envoi de la réclamation n’est pas renseignée.',
        }
      : {
          tone: 'warn',
          title: 'À réclamer',
          text:
            'Envoyez la réclamation au transporteur' +
            (claimed ? ' (' + eur(claimed) + ')' : '') +
            '.',
        };
  if (!dec && r?.carrierReplyAt)
    return {
      tone: 'warn',
      title: 'Réponse reçue, décision à noter',
      text: 'Le transporteur a répondu le ' + fr(r.carrierReplyAt) + ' : notez sa décision.',
    };
  if (!dec)
    return {
      tone: 'acc',
      title: 'Attendue' + (claimed ? ' : ' + eur(claimed) : ''),
      text:
        'Réclamation envoyée le ' +
        fr(r.carrierSentAt) +
        (r.carrierResponseDue
          ? ' ; réponse attendue le ' + fr(r.carrierResponseDue) + '.'
          : ' ; date de réponse attendue à renseigner.'),
    };
  if (dec === 'Refusé')
    return c.compensated
      ? {
          tone: 'warn',
          title: 'Refusée, mais ' + eur(c.compensated) + ' saisis',
          text: 'Vérifiez : décision « Refusé » avec une indemnisation notée.',
        }
      : { tone: 'bad', title: 'Refusée', text: 'Le transporteur refuse : rien ne sera versé.' };
  if (dec === 'Ne concerne pas le transporteur')
    return {
      tone: 'mut',
      title: 'Rien à attendre',
      text: 'Décision « Ne concerne pas le transporteur ».',
    };
  if (!c.compensated)
    return {
      tone: 'warn',
      title: (dec === 'Partiel' ? 'Acceptée en partie' : 'Acceptée') + ', versement à saisir',
      text: 'Notez le montant reçu dès qu’il arrive.',
    };
  const over =
    c.given && c.compensated > c.given
      ? ' Il a versé plus que ce qui a été donné au client : vérifiez.'
      : '';
  return {
    tone: dec === 'Partiel' ? 'warn' : 'ok',
    title: 'Reçue : ' + eur(c.compensated),
    text:
      (dec === 'Partiel'
        ? 'Accord partiel' + (claimed ? ' sur ' + eur(claimed) + ' réclamés' : '') + '.'
        : 'Accord complet.') + over,
  };
}

/** Points à vérifier (incohérences entre résultat, faute, statut et justificatif) */
export function responsibilityChecks(r) {
  const out = [];
  const who = r?.imputation || '';
  const outcome = r?.outcome || '';
  if (who === 'Transporteur' && notProven(outcome))
    out.push(
      'Le résultat « ' +
        outcome +
        ' » veut dire que le litige n’est pas avéré : il ne va pas avec une faute du transporteur.',
    );
  if (who === 'Transporteur' && ['Inversion', 'Logistique', 'Montage'].includes(outcome))
    out.push('Le résultat « ' + outcome + ' » vient d’habitude de chez nous : vérifiez la faute.');
  if (
    who &&
    who !== 'Transporteur' &&
    ['Colis perdu', 'Retard de livraison classique', 'Retard de livraison express'].includes(
      outcome,
    )
  )
    out.push(
      'Le résultat « ' + outcome + ' » vient d’habitude du transporteur : vérifiez la faute.',
    );
  if (r?.status === 'Résolu' && carrierAtFault(r) && r?.carrierSentAt && !r?.carrierDecision)
    out.push(
      'Dossier clôturé alors que la réponse du transporteur est attendue : notez-la quand elle arrive (le dossier transporteur reste suivi).',
    );
  if (r?.status === 'Résolu' && who && r?.faultState !== 'etablie')
    out.push(
      'Dossier résolu avec une responsabilité encore présumée : passez-la en « Établie » si elle est confirmée.',
    );
  if (r?.faultState === 'etablie' && who && !String(r?.faultProof || '').trim())
    out.push(
      'Responsabilité établie sans justificatif : indiquez la preuve (attestation, photo, expertise).',
    );
  return out;
}

/** Ligne d'historique si la faute a changé entre deux versions du dossier (sinon null) */
export function faultChange(before, after, member, now) {
  const changed =
    (before?.imputation || '') !== (after?.imputation || '') ||
    (before?.faultDetail || '') !== (after?.faultDetail || '') ||
    (before?.faultState || '') !== (after?.faultState || '');
  if (!changed) return null;
  return {
    date: now,
    by: String(member?.email || '').toLowerCase(),
    name: member?.name || '',
    fault: faultLabel(after),
    state: after?.faultState === 'etablie' ? 'Établie' : after?.imputation ? 'Présumée' : '',
    proof: String(after?.faultProof || '').slice(0, 300),
  };
}

/**
 * Reprise des dossiers existants (28/11/2026) : précision et certitude déduites de l'imputation.
 * Dossier résolu avec une imputation : faute établie (« reprise de la clôture ») ; dossier en
 * cours : présumée. Renvoie les champs à poser, ou null si rien à changer.
 */
export function backfillFault(r) {
  if (!r?.imputation || r.faultState) return null;
  let detail = '';
  const outcome = r.outcome || '';
  const creditImputations = (r.credits || []).map((c) => c.imputation).filter(Boolean);
  if (r.imputation === 'Interne') {
    detail =
      DETAIL_BY_OUTCOME[outcome] && FAULT_DETAILS.Interne.includes(DETAIL_BY_OUTCOME[outcome])
        ? DETAIL_BY_OUTCOME[outcome]
        : '';
    if (!detail && creditImputations.includes('Atelier / montage')) detail = 'Atelier / montage';
    if (!detail && creditImputations.includes('Fournisseur / fabricant'))
      detail = 'Produit défectueux';
    if (!detail && creditImputations.includes('Logistique / préparation'))
      detail = 'Préparation / logistique';
  } else if (r.imputation === 'Autre') {
    detail = notProven(outcome)
      ? 'Client'
      : creditImputations.includes('Geste commercial')
        ? 'Geste commercial'
        : 'Tiers';
  }
  const resolved = r.status === 'Résolu';
  return {
    faultDetail: detail,
    faultState: resolved ? 'etablie' : 'presumee',
    faultProof: resolved
      ? 'Imputation reprise de la clôture du dossier'
      : String(r.faultProof || ''),
  };
}
