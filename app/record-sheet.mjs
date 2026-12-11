// Contenu de la fiche d'un dossier, commun à l'impression (app/print-sheet.tsx) et au fichier
// PDF téléchargé (app/record-pdf.mjs) : les deux montrent exactement les mêmes informations.
import { stakeOf } from './advanced-filters.mjs';
import { contentTypeOf, formatSize, isInline } from './attachment-rules.mjs';
import { CREDIT_FAMILIES, CREDIT_STATUSES } from './credit-requests.mjs';
import { dateTime, importInfo } from './datetime.mjs';
import { isNotFounded } from './outcomes.mjs';

export const money = (v) =>
  new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(Number(v) || 0);
export const day = (v) =>
  v ? new Date(v).toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris' }) : '—';

// Lignes vides ou « — » : non affichées
const rows = (list) =>
  list
    .filter(([, v]) => v !== undefined && v !== null && v !== '' && v !== '—')
    .map(([label, v]) => [label, String(v)]);

export function attachmentUrl(r, a) {
  return '/api/attachments?id=' + encodeURIComponent(r.id) + '&att=' + encodeURIComponent(a.id);
}

/**
 * @typedef {{ ref: string, title: string, edited: string,
 *   status: { status: string, rest: string },
 *   groups: { title: string, rows: [string, string][] }[],
 *   description: string,
 *   credits: { id: string, cells: string[] }[],
 *   transport: { id: string, head: string, meta: string, text: string }[],
 *   comments: { id: string, meta: string, text: string }[],
 *   history: [string, string, string][],
 *   files: { id: string, line: string }[],
 *   photos: { id: string, name: string, url: string }[] }} RecordSheet
 */

/**
 * Fiche d'un dossier, prête à afficher.
 * @param {any} r dossier
 * @param {{ members?: any[], editor?: string, now?: Date }} options
 * @returns {RecordSheet}
 */
export function recordSheet(r, { members = [], editor = '', now = new Date() } = {}) {
  const name = (email) => members.find((m) => m.email === email)?.name || email || '—';
  const imported = importInfo(r);
  const attachments = r.attachments || [];
  return {
    ref: r.ref,
    title: r.title,
    edited: 'Éditée le ' + dateTime(now.toISOString()) + ' par ' + (editor || '—'),
    status: {
      status: r.status,
      rest: ' · Origine : ' + r.origin + (r.priority === 'Haute' ? ' · Priorité haute' : ''),
    },
    groups: [
      {
        title: 'Dossier',
        rows: rows([
          ['Ouvert le', day(r.created)],
          ['Clôturé le', r.closed ? day(r.closed) : ''],
          ['Réouvertures', (r.reopened || []).map(day).join(', ')],
          [
            'Importé le',
            imported
              ? dateTime(imported.date) + (imported.file ? ' (' + imported.file + ')' : '')
              : '',
          ],
          ['Type à l’ouverture', r.type],
          ['Créé par', name(r.creator)],
          ['Agent litige', r.assignee ? name(r.assignee) : 'Non attribué'],
          ['Demandeur', r.requester],
        ]),
      },
      {
        title: 'Commande et produit',
        rows: rows([
          ['Compte client', r.customerAccount],
          ['Commande', r.order],
          ['Montant concerné par le litige', money(stakeOf(r))],
          ['Enseigne', r.brand],
          ['Type de produit', r.productType],
          ['Référence produit', r.productRef],
          ['N° de ticket', r.ticket],
          ['BT', r.bt],
          ['BT non concernés', r.btOther],
          ['N° de facture', r.invoice],
        ]),
      },
      {
        title: 'Transporteur',
        rows: rows([
          ['Transporteur', r.carrier],
          ['Réf. réclamation', r.carrierCaseRef],
          ['État', r.carrierStatus],
          ['Transmis le', r.carrierSentAt ? day(r.carrierSentAt) : ''],
          ['Réponse attendue', r.carrierResponseDue ? day(r.carrierResponseDue) : ''],
          ['Réponse reçue le', r.carrierReplyAt ? day(r.carrierReplyAt) : ''],
          ['Indemnisation', r.compensation ? money(r.compensation) : ''],
          ['État indemnisation', r.compensationState],
        ]),
      },
      {
        title: 'Résultat',
        rows: rows([
          [
            'Conclusion',
            r.outcome ? (isNotFounded(r.outcome) ? 'Non fondé · ' : 'Fondé · ') + r.outcome : '',
          ],
          ['Qualification', r.resolution?.verdict],
          ['Motif', r.resolution?.reason],
          ['Solution', r.solution],
          ['N° d’avoir', r.creditNumber],
          ['Montant de l’avoir', r.creditIssued ? money(r.credit) : ''],
          ['Avoir émis le', r.creditCreated ? day(r.creditCreated) : ''],
          ['Étape côté client', r.clientStage],
        ]),
      },
    ],
    description: r.description || '',
    credits: (r.credits || []).map((c) => ({
      id: c.id,
      cells: [
        dateTime(c.requestedAt),
        (CREDIT_FAMILIES[c.family] || c.family) +
          ' · ' +
          c.reason +
          ' · imputation ' +
          c.imputation +
          (c.issue ? ' · n° ' + c.issue.number : ''),
        money(c.approvedAmount ?? c.amount),
        CREDIT_STATUSES[c.status] || c.status,
      ],
    })),
    transport: (r.transportMessages || []).map((m) => ({
      id: m.id,
      head: m.kind + ' · ' + m.subject,
      meta: m.contact + ' · échange du ' + dateTime(m.date) + ' · consigné par ' + m.author,
      text: m.body || '',
    })),
    comments: (r.comments || []).map((c) => ({
      id: c.id,
      meta: c.author + ' · le ' + dateTime(c.date),
      text: c.text || '',
    })),
    history: (r.history || []).map((h) => [
      h.author === 'Migration' ? day(h.date) : dateTime(h.date),
      String(h.text ?? ''),
      h.author || '',
    ]),
    files: attachments.map((a) => ({
      id: a.id,
      line:
        a.name +
        ' · ' +
        formatSize(a.size) +
        ' · ajoutée par ' +
        a.author +
        ' le ' +
        dateTime(a.date),
    })),
    photos: attachments
      .filter((a) => isInline(contentTypeOf(a.name)))
      .map((a) => ({ id: a.id, name: a.name, url: attachmentUrl(r, a) })),
  };
}

// Nom du fichier téléchargé : « LIT-2026-1283 - Colis déclaré livré, non reçu.pdf »
export function recordPdfName(r) {
  const title = String(r.title || '')
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
  return (r.ref || 'dossier') + (title ? ' - ' + title : '') + '.pdf';
}
