// Volet « Côté client » de la fiche, enregistré par la RC et le SAV (action client-followup).
// Depuis le 04/12/2026 la RC et le SAV y modifient tout le volet : étape et prochaine action,
// produit renvoyé, frais engagés, numéro de facture et valeur récupérée. Les avoirs gardent
// leur circuit (onglet Avoirs).
import { stampMilestones } from './delays.mjs';
import { pushInfoLine } from './autosave.mjs';

const AMOUNTS = ['resent', 'fees', 'recovered'];

/**
 * Applique le suivi client au dossier (modifié en place). Renvoie un message d'erreur, ou ''.
 * Un champ absent de la demande garde sa valeur (ancien écran).
 * @param {Record<string, any>} r dossier
 * @param {Record<string, any>} b demande
 * @param {string[]} stages étapes côté client de la liste (Paramètres)
 */
export function applyClientFollowup(r, b, stages, author, now) {
  // Étape de la liste, ou ancienne étape inchangée (reprise de SharePoint, hors liste)
  if (!stages.includes(b.clientStage) && b.clientStage !== r.clientStage)
    return 'Étape client invalide.';
  const amounts = {};
  for (const k of AMOUNTS) {
    if (b[k] === undefined) continue;
    const v = Number(b[k] || 0);
    if (!Number.isFinite(v) || v < 0) return 'Montant invalide';
    amounts[k] = Math.round(v * 100) / 100;
  }
  const stageChanged = b.clientStage !== r.clientStage;
  r.clientStage = b.clientStage;
  r.rcCheck = String(b.rcCheck || '').slice(0, 500);
  r.followUp = String(b.followUp || '').slice(0, 500);
  Object.assign(r, amounts);
  if (b.invoice !== undefined) r.invoice = String(b.invoice || '').slice(0, 1000);
  r.history = r.history || [];
  // Nouvelle étape : notée ; sinon une seule ligne pour des enregistrements rapprochés
  if (stageChanged) r.history.push({ date: now, text: 'Suivi client : ' + r.clientStage, author });
  else pushInfoLine(r.history, author, now);
  stampMilestones(r, now);
  return '';
}
