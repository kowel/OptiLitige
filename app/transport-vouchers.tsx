'use client';
// Onglet « Bons de transport » du dossier : bons utilisés pour solutionner le client.
// Règles : app/transport-vouchers.mjs
import { useState } from 'react';
import { Plus, Trash2, Truck, X } from 'lucide-react';
import { useConfirm } from './confirm-dialog';
import { removesVoucher } from './roles.mjs';
import { dateTime } from './datetime.mjs';
import { MAX_VOUCHER_LENGTH, cleanVoucherNumber } from './transport-vouchers.mjs';
import type { Dossier } from './types';

interface Props {
  record: Dossier;
  /** Peut noter des bons (tous les services) */
  canEdit: boolean;
  /** Personne connectée : retire tous les bons (service litige) ou seulement les siens (RC, SAV) */
  member: { email: string; role: string };
  busy: boolean;
  onAction: (payload: { action: string } & Record<string, unknown>) => Promise<boolean>;
}

export default function TransportVouchers({ record, canEdit, member, busy, onAction }: Props) {
  const vouchers = record.transportVouchers || [];
  // Lignes à remplir ; « + » en ajoute une
  const [lines, setLines] = useState<string[]>(['']);
  const { ask, dialog } = useConfirm();
  const filled = lines.map(cleanVoucherNumber).filter(Boolean);

  async function save() {
    if (!filled.length) return;
    if (await onAction({ action: 'voucher-add', numbers: filled })) setLines(['']);
  }

  async function remove(id: string, number: string) {
    if (
      !(await ask({
        title: 'Retirer ce bon de transport ?',
        text: <p>« {number} »</p>,
        confirmLabel: 'Retirer',
      }))
    )
      return;
    await onAction({ action: 'voucher-delete', voucherId: id });
  }

  return (
    <div className="vouchers">
      {dialog}
      {vouchers.length ? (
        <ul className="voucher-list">
          {vouchers.map((v) => (
            <li key={v.id}>
              <span className="voucher-icon">
                <Truck size={17} />
              </span>
              <div>
                <b>{v.number}</b>
                <small>
                  Noté par {v.author} le {dateTime(v.date)}
                </small>
              </div>
              {canEdit && removesVoucher(member, v) && (
                <button
                  type="button"
                  aria-label={'Retirer le bon ' + v.number}
                  title="Retirer"
                  disabled={busy}
                  onClick={() => remove(v.id, v.number)}
                >
                  <Trash2 size={15} />
                </button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted">Aucun bon de transport pour ce dossier.</p>
      )}
      {canEdit && (
        <form
          className="voucher-form"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          {lines.map((value, i) => (
            <div className="voucher-line" key={i}>
              <label>
                N° du bon de transport{lines.length > 1 ? ' ' + (i + 1) : ''}
                <input
                  value={value}
                  maxLength={MAX_VOUCHER_LENGTH}
                  placeholder="Ex. : 6A12345678901"
                  autoFocus={i > 0 && i === lines.length - 1}
                  onChange={(e) => setLines(lines.map((x, j) => (j === i ? e.target.value : x)))}
                />
              </label>
              {lines.length > 1 && (
                <button
                  type="button"
                  className="voucher-line-remove"
                  aria-label="Retirer cette ligne"
                  title="Retirer cette ligne"
                  onClick={() => setLines(lines.filter((_, j) => j !== i))}
                >
                  <X size={15} />
                </button>
              )}
            </div>
          ))}
          <div className="voucher-actions">
            <button
              type="button"
              className="secondary"
              disabled={lines.length >= 20}
              onClick={() => setLines([...lines, ''])}
            >
              <Plus size={15} /> Ajouter une ligne
            </button>
            <button type="submit" className="primary" disabled={busy || !filled.length}>
              {filled.length > 1 ? 'Enregistrer les ' + filled.length + ' bons' : 'Enregistrer'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
