'use client';
import { useState } from 'react';
import {
  ArrowUpRight,
  ChevronDown,
  FileBarChart,
  Filter,
  FolderOpen,
  RotateCcw,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import PeriodPicker from './period-picker';
import {
  ANALYTICS_LABELS,
  EMPTY_ANALYTICS,
  countAnalytics,
  describeAnalytics,
} from './analytics-filters.mjs';
import { SOURCE_LABELS } from './advanced-filters.mjs';
import { FRAUD_FILTERS } from './fraud-flag.mjs';
import { OUTCOME_FILTERS } from './outcomes.mjs';

export type AnalyticsFilters = typeof EMPTY_ANALYTICS;
export interface AnalyticsOptions {
  brands: string[];
  stores: string[];
  carriers: string[];
  types: string[];
  outcomes: string[];
  products: string[];
  members: { email: string; name: string }[];
}

// Grande barre de filtres en haut d'« Analyses & rapports » : période + critères.
// Tout l'écran en dessous (indicateurs, graphiques, issues, tableau) suit ces choix.
// Les critères les plus utiles restent visibles, les autres sont repliés dans « Autres filtres » ;
// les filtres posés s'affichent en pastilles, à retirer d'un clic (28/12/2026).
const MAIN: (keyof AnalyticsFilters)[] = ['brand', 'carrier', 'type', 'outcome'];

export default function AnalyticsFilterBar({
  filters,
  onChange,
  options,
  period,
  onPeriod,
  shown,
  total,
  onExport,
  onReport,
  onOpenList,
  title = 'Filtres des analyses',
  showPeriod = true,
}: {
  filters: AnalyticsFilters;
  onChange: (f: AnalyticsFilters) => void;
  options: AnalyticsOptions;
  period: string;
  onPeriod: (p: string) => void;
  shown: number;
  total: number;
  onExport: () => void;
  onReport?: () => void;
  onOpenList?: () => void;
  /** Titre de la barre (Vue d'ensemble : « Filtres de la vue d'ensemble ») */
  title?: string;
  /** Choix de la période (absent de la Vue d'ensemble : ses indicateurs ne dépendent pas d'elle) */
  showPeriod?: boolean;
}) {
  const active = countAnalytics(filters);
  const set = (key: keyof AnalyticsFilters, value: string) => {
    const next = { ...filters, [key]: value };
    // Le magasin n'a de sens qu'avec l'enseigne « MAGASIN » (ou sans enseigne choisie)
    if (key === 'brand' && value && value !== 'MAGASIN') next.store = '';
    onChange(next);
  };
  const select = (key: keyof AnalyticsFilters, all: string, items: [string, string][]) => (
    <label className={filters[key] ? 'on' : ''}>
      <span>{ANALYTICS_LABELS[key]}</span>
      <select
        aria-label={ANALYTICS_LABELS[key]}
        value={filters[key]}
        onChange={(e) => set(key, e.target.value)}
      >
        <option value="">{all}</option>
        {items.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
    </label>
  );
  const plain = (list: string[]) => list.map((v) => [v, v] as [string, string]);
  const [open, setOpen] = useState(false);
  const activeKeys = (Object.keys(EMPTY_ANALYTICS) as (keyof AnalyticsFilters)[]).filter(
    (k) => filters[k],
  );
  // Filtres posés parmi ceux de « Autres filtres » (le magasin est visible avec l'enseigne MAGASIN)
  const hidden = activeKeys.filter(
    (k) => !MAIN.includes(k) && !(k === 'store' && filters.brand === 'MAGASIN'),
  ).length;
  // Le magasin n'a de sens qu'avec l'enseigne « MAGASIN », ou sans enseigne choisie
  const store = select('store', 'Tous', plain(options.stores));

  return (
    <section className="analytics-filter-bar" aria-label={title}>
      <div className="afb-head">
        <h2>
          <Filter size={17} /> {title}
        </h2>
        <span className="afb-count">
          <b>{shown}</b> dossier(s) sur {total}
          {showPeriod && ' de la période'}
          {active > 0 && <em> · {active} filtre(s) actif(s)</em>}
        </span>
        <div className="afb-actions">
          {onReport && (
            <button type="button" className="secondary" onClick={onReport}>
              <FileBarChart size={15} /> Rapport (PDF)
            </button>
          )}
          {onOpenList && (
            <button
              type="button"
              className="primary"
              onClick={onOpenList}
              disabled={shown === 0}
              title="Ouvrir la liste des dossiers avec la période et les filtres ci-dessous"
            >
              <FolderOpen size={15} /> Voir les dossiers concernés ({shown})
            </button>
          )}
          <button type="button" className="secondary" onClick={onExport}>
            <ArrowUpRight size={15} /> Exporter les dossiers filtrés
          </button>
        </div>
      </div>
      <div className="afb-grid">
        {showPeriod && (
          <label className="afb-period">
            <span>Période d’ouverture</span>
            <PeriodPicker value={period} onChange={onPeriod} label="Période d’ouverture" />
          </label>
        )}
        {select('brand', 'Toutes', plain(options.brands))}
        {filters.brand === 'MAGASIN' && store}
        {select('carrier', 'Tous', plain(options.carriers))}
        {select('type', 'Tous', plain(options.types))}
        {select('outcome', 'Toutes', [
          ...Object.entries(OUTCOME_FILTERS),
          ...plain(options.outcomes),
        ])}
        <button
          type="button"
          className={'afb-more' + (open ? ' open' : '')}
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          <SlidersHorizontal size={15} /> Autres filtres
          {hidden > 0 && <b>{hidden}</b>}
          <ChevronDown size={15} className="afb-chevron" />
        </button>
      </div>
      {open && (
        <div className="afb-groups">
          <div role="group" aria-label="Dossier">
            <h3>Dossier</h3>
            <div>
              {!filters.brand && store}
              {select('productType', 'Tous', plain(options.products))}
              {select('origin', 'Toutes', plain(['Transport', 'Interne']))}
              {select('priority', 'Toutes', [
                ['urgent', 'Urgents seulement'],
                ['normal', 'Hors urgents'],
              ])}
            </div>
          </div>
          <div role="group" aria-label="Ouvert par">
            <h3>Ouvert par</h3>
            <div>
              {select('source', 'Tous', Object.entries(SOURCE_LABELS) as [string, string][])}
              {select('assignee', 'Tous', [
                ['none', 'Auteur sans compte'],
                ...options.members.map((m) => [m.email, m.name || m.email] as [string, string]),
              ])}
            </div>
          </div>
          <div role="group" aria-label="Suites données">
            <h3>Suites données</h3>
            <div>
              {select('credit', 'Avec ou sans', [
                ['with', 'Avec avoir'],
                ['without', 'Sans avoir'],
              ])}
              {select('imputation', 'Toutes', [
                ['Interne', 'Interne'],
                ['Transporteur', 'Transporteur'],
                ['Autre', 'Autre'],
                ['none', 'Non précisée'],
              ])}
              {select('fraud', 'Avec ou sans', Object.entries(FRAUD_FILTERS))}
            </div>
          </div>
        </div>
      )}
      {active > 0 && (
        <div className="afb-chips">
          {activeKeys.map((k) => (
            <button key={k} type="button" title="Retirer ce filtre" onClick={() => set(k, '')}>
              {describeAnalytics({ [k]: filters[k] }, options.members)[0]} <X size={13} />
            </button>
          ))}
          <button
            type="button"
            className="afb-reset"
            onClick={() => onChange({ ...EMPTY_ANALYTICS })}
          >
            <RotateCcw size={13} /> Réinitialiser
          </button>
        </div>
      )}
    </section>
  );
}
