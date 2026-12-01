'use client';
import { Scale } from 'lucide-react';
import type { ReactNode } from 'react';
import {
  FAULT_OPTIONS,
  faultKey,
  faultLabel,
  indemnityInfo,
  parseFault,
  payInfo,
  responsibilityChecks,
} from './responsibility.mjs';
import { dateTime } from './datetime.mjs';
import type { Dossier } from './types';

// Bloc « Conclusion et responsabilité » de la fiche : le litige est-il fondé, ce qui s'est
// vraiment passé (app/conclusion-fields.tsx), qui est en faute, qui paie, quelle indemnisation
// attendre du transporteur, points à vérifier et historique des changements de faute.
// Règles : app/responsibility.mjs. Depuis le 01/12/2026, plus de « Présumée / Établie » ni de
// justificatif à saisir : la faute choisie est la faute retenue (les preuves vont en pièces jointes).

type Patch = Partial<Dossier>;
const TONE: Record<string, string> = { ok: 'ok', warn: 'warn', bad: 'bad', acc: 'acc', mut: '' };

export default function ResponsibilityPanel({
  saved,
  preview,
  canEdit,
  onChange,
  conclusion,
}: {
  /** Dossier tel qu'enregistré (historique) */
  saved: Dossier;
  /** Dossier avec les modifications en cours (calculs en direct) */
  preview: Dossier;
  canEdit: boolean;
  onChange: (patch: Patch) => void;
  /** Questions « fondé ? » et « ce qui s'est vraiment passé », affichées avant la faute */
  conclusion?: ReactNode;
}) {
  const pay = payInfo(preview);
  const indem = indemnityInfo(preview);
  const checks = responsibilityChecks(preview);
  const pending = faultKey(preview) !== faultKey(saved);
  const log = Array.isArray(saved.faultLog) ? saved.faultLog : [];
  const proofAsk =
    canEdit &&
    preview.imputation === 'Transporteur' &&
    preview.carrierDecision === 'Refusé' &&
    !!preview.carrierProof;
  const choose = (value: string) => {
    const f = parseFault(value);
    if (!f) return;
    onChange({ ...f, faultState: f.imputation ? 'etablie' : '' });
  };
  const proven = (value: string) => {
    const f = parseFault(value);
    if (!f) return;
    onChange({
      ...f,
      faultState: 'etablie',
      faultProof:
        preview.faultProof ||
        'Preuve fournie par le transporteur' +
          (preview.carrierReplyAt
            ? ' le ' + String(preview.carrierReplyAt).slice(0, 10).split('-').reverse().join('/')
            : ''),
      ...(f.faultDetail === 'Client' && !preview.outcome ? { outcome: 'Fraude étiquette' } : {}),
    });
  };
  return (
    <section className="responsibility" aria-label="Responsabilité">
      <h3>
        <Scale size={16} /> Conclusion et responsabilité
        <span className="lane-tag">{canEdit ? 'modifiable' : 'lecture seule'}</span>
      </h3>
      <div className="resp-grid">
        <div>
          {conclusion}
          <label>
            Qui est en faute ?
            <select
              disabled={!canEdit}
              value={faultKey(preview)}
              onChange={(e) => choose(e.target.value)}
            >
              {!FAULT_OPTIONS.some(([v]) => v === faultKey(preview)) && (
                <option value={faultKey(preview)}>{faultLabel(preview)}</option>
              )}
              {FAULT_OPTIONS.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className={'resp-box ' + TONE[pay.tone]}>
          <small>Qui paie</small>
          <b>{pay.title}</b>
          <p>{pay.text}</p>
        </div>
        <div className={'resp-box ' + TONE[indem.tone]}>
          <small>Indemnisation du transporteur</small>
          <b>{indem.title}</b>
          <p>{indem.text}</p>
        </div>
      </div>
      {proofAsk && (
        <div className="resp-proof" role="alert">
          <b>Le transporteur a prouvé qu’il n’est pas en faute.</b>
          <span>Qui est en faute, alors ?</span>
          <span className="resp-proof-actions">
            <button type="button" onClick={() => proven('Autre|Client')}>
              Le client (fraude, livraison conforme, pas de réserves client)
            </button>
            <button type="button" onClick={() => proven('Autre|Tiers')}>
              Un tiers
            </button>
            <button type="button" onClick={() => proven('Interne|')}>
              Nous
            </button>
            <button type="button" onClick={() => onChange({ carrierProof: false })}>
              Contester, garder le transporteur
            </button>
          </span>
        </div>
      )}
      {checks.map((c) => (
        <p key={c} className="resp-check">
          {c}
        </p>
      ))}
      <details className="resp-log" open={log.length > 0 || pending}>
        <summary>Historique de la faute</summary>
        <ul>
          {log.map((l, i) => (
            <li key={i}>
              <span className="muted">{dateTime(l.date)}</span>
              <b>{l.fault}</b>
              {l.proof && <span className="muted">{l.proof}</span>}
              <span className="muted resp-who">{l.name}</span>
            </li>
          ))}
          {pending && (
            <li className="pending">
              <span className="muted">Non enregistré</span>
              <b>{faultLabel(preview)}</b>
            </li>
          )}
          {!log.length && !pending && (
            <li>
              {saved.imputation ? (
                <>
                  <b>{faultLabel(saved)}</b>
                  <span className="muted">aucun changement enregistré depuis</span>
                </>
              ) : (
                <span className="muted">Pas encore de responsabilité indiquée.</span>
              )}
            </li>
          )}
        </ul>
      </details>
    </section>
  );
}
