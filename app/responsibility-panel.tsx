'use client';
import { Scale } from 'lucide-react';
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

// Bloc « Responsabilité » de la fiche : qui est en faute (présumée puis établie, avec
// justificatif), qui paie, quelle indemnisation attendre du transporteur, points à vérifier et
// historique des changements. Règles : app/responsibility.mjs.

type Patch = Partial<Dossier>;
const TONE: Record<string, string> = { ok: 'ok', warn: 'warn', bad: 'bad', acc: 'acc', mut: '' };

export default function ResponsibilityPanel({
  saved,
  preview,
  canEdit,
  onChange,
}: {
  /** Dossier tel qu'enregistré (historique) */
  saved: Dossier;
  /** Dossier avec les modifications en cours (calculs en direct) */
  preview: Dossier;
  canEdit: boolean;
  onChange: (patch: Patch) => void;
}) {
  const pay = payInfo(preview);
  const indem = indemnityInfo(preview);
  const checks = responsibilityChecks(preview);
  const state = preview.faultState || (preview.imputation ? 'presumee' : '');
  const pending =
    faultKey(preview) !== faultKey(saved) ||
    (preview.faultState || '') !== (saved.faultState || '');
  const log = Array.isArray(saved.faultLog) ? saved.faultLog : [];
  const proofAsk =
    canEdit &&
    preview.imputation === 'Transporteur' &&
    preview.carrierDecision === 'Refusé' &&
    !!preview.carrierProof;
  const choose = (value: string) => {
    const f = parseFault(value);
    if (!f) return;
    onChange({ ...f, faultState: f.imputation ? state || 'presumee' : '' });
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
        <Scale size={16} /> Responsabilité
        <span className="lane-tag">{canEdit ? 'modifiable' : 'lecture seule'}</span>
      </h3>
      <div className="resp-grid">
        <div>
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
          {preview.imputation && (
            <div className="resp-state" role="group" aria-label="Certitude de la faute">
              {(
                [
                  ['presumee', 'Présumée'],
                  ['etablie', 'Établie'],
                ] as const
              ).map(([v, l]) => (
                <button
                  type="button"
                  key={v}
                  disabled={!canEdit}
                  aria-pressed={state === v}
                  className={state === v ? 'active' : ''}
                  onClick={() => onChange({ faultState: v })}
                >
                  {l}
                </button>
              ))}
            </div>
          )}
          {preview.imputation && (
            <label>
              Justificatif
              <input
                disabled={!canEdit}
                maxLength={300}
                placeholder="Ex. attestation de fraude du transporteur (pièce jointe)"
                value={preview.faultProof || ''}
                onChange={(e) => onChange({ faultProof: e.target.value })}
              />
              <small className="field-note">
                Présumée : ce qu’on pense au départ. Établie : prouvée (attestation, photo,
                expertise).
              </small>
            </label>
          )}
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
        <summary>Historique de la responsabilité</summary>
        <ul>
          {log.map((l, i) => (
            <li key={i}>
              <span className="muted">{dateTime(l.date)}</span>
              <b>{l.fault}</b>
              {l.state && (
                <span className={'resp-pill ' + (l.state === 'Établie' ? 'ok' : 'warn')}>
                  {l.state}
                </span>
              )}
              {l.proof && <span className="muted">{l.proof}</span>}
              <span className="muted resp-who">{l.name}</span>
            </li>
          ))}
          {pending && (
            <li className="pending">
              <span className="muted">Non enregistré</span>
              <b>{faultLabel(preview)}</b>
              {preview.imputation && (
                <span className={'resp-pill ' + (state === 'etablie' ? 'ok' : 'warn')}>
                  {state === 'etablie' ? 'Établie' : 'Présumée'}
                </span>
              )}
            </li>
          )}
          {!log.length && !pending && (
            <li>
              {saved.imputation ? (
                <>
                  <b>{faultLabel(saved)}</b>
                  <span className={'resp-pill ' + (saved.faultState === 'etablie' ? 'ok' : 'warn')}>
                    {saved.faultState === 'etablie' ? 'Établie' : 'Présumée'}
                  </span>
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
