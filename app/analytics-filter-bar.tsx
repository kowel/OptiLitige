'use client';
import {
  ArrowUpRight,
  ChevronDown,
  ChevronUp,
  FileBarChart,
  Filter,
  FolderOpen,
  RotateCcw,
  X,
} from 'lucide-react';
import { useHelpOpen, setHelpOpen } from './help-tip';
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
// Tous les critères sont affichés, rangés par groupe ; « Réduire les filtres » ne garde que les
// principaux (choix retenu sur le poste, commun aux deux barres). Les filtres posés sont rappelés
// en pastilles, à retirer d'un clic, même quand la barre est réduite (28/12/2026).
const DISPLAY = 'barre-filtres';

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
  const activeKeys = (Object.keys(EMPTY_ANALYTICS) as (keyof AnalyticsFilters)[]).filter(
    (k) => filters[k],
  );
  const expanded = useHelpOpen(DISPLAY);
  // Filtres principaux, présents dans les deux affichages
  const periodField = showPeriod && (
    <label className="afb-period">
      <span>Période d’ouverture</span>
      <PeriodPicker value={period} onChange={onPeriod} label="Période d’ouverture" />
    </label>
  );
  const brandField = select('brand', 'Toutes', plain(options.brands));
  const storeField =
    (!filters.brand || filters.brand === 'MAGASIN') &&
    select('store', 'Tous', plain(options.stores));
  const carrierField = select('carrier', 'Tous', plain(options.carriers));
  const typeField = select('type', 'Tous', plain(options.types));
  const outcomeField = select('outcome', 'Toutes', [
    ...Object.entries(OUTCOME_FILTERS),
    ...plain(options.outcomes),
  ]);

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
        <button
          type="button"
          className="text-btn afb-toggle"
          aria-expanded={expanded}
          onClick={() => setHelpOpen(DISPLAY, !expanded)}
        >
          {expanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}{' '}
          {expanded ? 'Réduire les filtres' : 'Afficher tous les filtres'}
        </button>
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
      {expanded ? (
        <div className="afb-groups">
          <div role="group" aria-label="Dossier" className="afb-g5">
            <h3>Dossier</h3>
            <div>
              {periodField}
              {brandField}
              {storeField}
              {carrierField}
              {select('origin', 'Toutes', plain(['Transport', 'Interne']))}
            </div>
          </div>
          <div role="group" aria-label="Ouvert par" className="afb-g2">
            <h3>Ouvert par</h3>
            <div>
              {select('source', 'Tous', Object.entries(SOURCE_LABELS) as [string, string][])}
              {select('assignee', 'Tous', [
                ['none', 'Auteur sans compte'],
                ...options.members.map((m) => [m.email, m.name || m.email] as [string, string]),
              ])}
            </div>
          </div>
          <div role="group" aria-label="Litige" className="afb-g4">
            <h3>Litige</h3>
            <div>
              {typeField}
              {outcomeField}
              {select('productType', 'Tous', plain(options.products))}
              {select('priority', 'Toutes', [
                ['urgent', 'Urgents seulement'],
                ['normal', 'Hors urgents'],
              ])}
            </div>
          </div>
          <div role="group" aria-label="Suites données" className="afb-g3">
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
      ) : (
        <div className="afb-groups afb-short">
          {periodField}
          {brandField}
          {filters.brand === 'MAGASIN' && storeField}
          {carrierField}
          {typeField}
          {outcomeField}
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
