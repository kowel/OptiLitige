'use client';
import { useState } from 'react';
import { ArrowUpRight, CalendarDays, Package, PackageOpen, Receipt, Truck } from 'lucide-react';
import { CreditProcess, euros } from './credit-panel';
import DossierRecap from './dossier-recap';
import { CREDIT_FAMILIES, CREDIT_KINDS, CREDIT_STATUSES, openCredits } from './credit-requests.mjs';
import { ageText, dateOnly, dateTime, daysSince } from './datetime.mjs';
import type { CreditRequest, CreditSettingsData, Dossier, Member } from './types';

// Type d'avoir bien visible (10/12/2026) : une pastille de couleur par type
const KIND_PILLS: Record<string, { label: string; Icon: typeof Package }> = {
  total: { label: 'Avoir total', Icon: Package },
  partial: { label: 'Avoir partiel', Icon: PackageOpen },
  shipping: { label: 'Frais de port', Icon: Truck },
};
/** Date de la demande, avec son âge : orange au-delà de 7 jours, rouge au-delà de 15 (17/12/2026) */
function RequestDate({ at }: { at?: string }) {
  const days = daysSince(at);
  if (days === null) return null;
  return (
    <span
      className={'credit-date' + (days >= 15 ? ' old' : days >= 7 ? ' aging' : '')}
      title={'Demande d’avoir du ' + dateTime(at)}
    >
      <CalendarDays size={14} aria-hidden="true" /> Demandée le {dateOnly(at)} · {ageText(days)}
    </span>
  );
}

function KindPill({ kind }: { kind: string }) {
  const k = KIND_PILLS[kind];
  if (!k) return null;
  return (
    <span
      className={'credit-kind-pill k-' + kind}
      title={(CREDIT_KINDS as Record<string, string>)[kind]}
    >
      <k.Icon size={15} aria-hidden="true" /> {k.label}
    </span>
  );
}

interface CreditQueueProps {
  records: Dossier[];
  /** Agents (nom de la personne attribuée dans le récapitulatif) */
  members: Member[];
  member: Member;
  settings: CreditSettingsData;
  busy: boolean;
  /** Envoie l'action pour le dossier donné */
  onAction: (
    record: Dossier,
    payload: { action: string } & Record<string, unknown>,
  ) => Promise<boolean>;
  onOpen: (record: Dossier) => void;
}

const FILTERS = [
  ['all', 'Toutes'],
  ['todo', 'À émettre'],
  ['manager', 'Validation admin'],
] as const;

// Deux onglets en haut (11/12/2026) : gros avoirs (1 000 € et plus) et les autres
const BIG_CREDIT = 1000;
const SIZE_TABS = [
  ['big', '1 000 € et plus'],
  ['small', 'Moins de 1 000 €'],
] as const;
const creditAmount = (c: CreditRequest) => Number(c.approvedAmount ?? c.amount ?? 0);

// « Avoirs à traiter » (service litige, responsables, admins) : toutes les demandes en cours,
// les plus anciennes d'abord, pour saisir les n° d'avoir de l'ERP en une fois (par exemple en
// fin de semaine), sans ouvrir chaque dossier.
export default function CreditQueue({
  records,
  members,
  member,
  settings,
  busy,
  onAction,
  onOpen,
}: CreditQueueProps) {
  const agentName = (email?: string) =>
    email ? members.find((m) => m.email === email)?.name || email : '';
  const [filter, setFilter] = useState<(typeof FILTERS)[number][0]>('all');
  const [size, setSize] = useState<(typeof SIZE_TABS)[number][0]>('big');
  const all = records
    .flatMap((r) => openCredits(r).map((c: CreditRequest) => ({ r, c })))
    .sort((a, b) => String(a.c.requestedAt).localeCompare(String(b.c.requestedAt)))
    .filter(({ c }) =>
      filter === 'all'
        ? true
        : filter === 'manager'
          ? c.status === 'manager'
          : c.status !== 'manager',
    );
  const bySize = {
    big: all.filter(({ c }) => creditAmount(c) >= BIG_CREDIT),
    small: all.filter(({ c }) => creditAmount(c) < BIG_CREDIT),
  };
  const items = bySize[size];
  const total = items.reduce((n, { c }) => n + creditAmount(c), 0);
  return (
    <section className="panel credit-queue">
      <div className="credit-size-tabs" role="tablist" aria-label="Montant des avoirs">
        {SIZE_TABS.map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={size === key}
            className={size === key ? 'active' : ''}
            onClick={() => setSize(key)}
          >
            {label} <span>{bySize[key].length}</span>
          </button>
        ))}
      </div>
      <div className="credit-queue-head">
        <div>
          <h2>
            <Receipt size={19} /> Avoirs à traiter
          </h2>
          <p className="muted">
            {items.length} demande(s) · {euros(total)} au total. Faites l’avoir dans l’ERP, puis
            saisissez son numéro et validez : la demande passe en « Émis » et la personne attribuée
            au dossier est prévenue.
          </p>
        </div>
        <div className="notification-tabs" role="group" aria-label="Filtrer les demandes">
          {FILTERS.map(([key, label]) => (
            <button
              key={key}
              type="button"
              className={filter === key ? 'active' : ''}
              onClick={() => setFilter(key)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      {items.length === 0 ? (
        <p className="muted">
          {size === 'big'
            ? 'Aucune demande d’avoir de 1 000 € ou plus en attente.'
            : 'Aucune demande d’avoir de moins de 1 000 € en attente.'}
        </p>
      ) : (
        items.map(({ r, c }) => (
          <article key={r.id + ':' + c.id} className={'credit-card s-' + c.status}>
            <header>
              <span className={'credit-status s-' + c.status}>
                {(CREDIT_STATUSES as Record<string, string>)[c.status]}
              </span>
              <b>{euros(c.approvedAmount ?? c.amount)}</b>
              <KindPill kind={c.kind} />
              <RequestDate at={c.requestedAt} />
              <span className="credit-queue-links">
                {/* Récapitulatif du dossier au survol, comme dans « Dossiers litiges » */}
                <DossierRecap r={r} agent={agentName(r.assignee)} />
                <button
                  type="button"
                  className="secondary credit-open"
                  title={'Ouvrir le dossier ' + r.ref}
                  onClick={() => onOpen(r)}
                >
                  Ouvrir le dossier {r.ref} <ArrowUpRight size={13} />
                </button>
              </span>
            </header>
            <p>
              <b>{r.title}</b>
            </p>
            {/* Références à reprendre dans l'ERP pour faire l'avoir */}
            <p className="credit-refs">
              <span>
                Compte client : <b>{r.customerAccount || '—'}</b>
              </span>
              <span>
                Commande : <b>{r.order || '—'}</b>
              </span>
              <span>
                Facture : <b>{r.invoice || '—'}</b>
              </span>
            </p>
            <p className="muted">
              {(CREDIT_FAMILIES as Record<string, string>)[c.family]} · {c.reason} · Imputation :{' '}
              {c.imputation}
            </p>
            <p className="muted">
              Demandé par {c.requestedByName} le {dateTime(c.requestedAt)}
            </p>
            {c.comment && <p className="credit-comment">« {c.comment} »</p>}
            {c.status === 'manager' && member.role !== 'Admin' && (
              <p className="credit-hint">En attente de la validation d’un admin.</p>
            )}
            <CreditProcess
              credit={c}
              member={member}
              settings={settings}
              busy={busy}
              onAction={(payload) => onAction(r, payload)}
            />
          </article>
        ))
      )}
    </section>
  );
}
