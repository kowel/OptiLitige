// Génère app/theme-contrast.generated.css : le mode « Contraste renforcé » (bouton Apparence →
// Lisibilité), au choix de chaque agent et par-dessus n'importe quel thème (Violet, Ardoise,
// Minuit, Graphite). Pour les personnes qui distinguent mal les gris sur gris (04/12/2026) :
//  - textes gris (secondaires, aides, libellés) nettement plus foncés en clair, plus clairs en
//    sombre ; textes de couleur un peu plus soutenus ;
//  - traits (bordures, séparateurs) bien visibles ;
//  - fonds teintés (bandeaux, zones de saisie) un peu plus marqués, pour détacher les cadres
//    blancs du fond de page.
// Le reste (cadres plus épais, titres plus appuyés) est écrit à la main dans
// app/theme-contrast.css. À relancer après une modification des couleurs (pnpm run theme:dark).
//
// Chaque bloc ne reprend que les déclarations dont la couleur change, avec un sélecteur plus
// précis que celui du thème qu'il renforce (fichier chargé après les thèmes).
import fs from 'node:fs';
import postcss from 'postcss';
import { mapColors, roleOf } from './theme-colors.mjs';
import { VARIANTS } from './theme-variants-def.mjs';

const OUT = 'app/theme-contrast.generated.css';
const DARK = ":root[data-theme='dark']";
const ON = "[data-contrast='fort']";
const LIGHT_FILES = ['app/globals.css'];
const DARK_FILES = ['app/theme-dark.generated.css', 'app/theme-dark.css'];

// ---- Renforcement des couleurs, selon le rôle (texte, trait, fond) ----
const light = {
  text: ({ h, s, l }) => {
    if (l > 0.93) return null; // texte blanc des boutons
    if (s < 0.4 && l > 0.25) return { h, s: s * 0.75, l: 0.14 + (l - 0.14) * 0.36 };
    if (l > 0.4) return { h, s, l: l * 0.74 };
    return null;
  },
  line: ({ h, s, l }) => (l > 0.68 ? { h, s, l: Math.max(0.55, l - 0.22) } : null),
  // Fonds teintés (fond de page, bandeaux, zones grisées) plus marqués ; le blanc reste blanc
  bg: ({ h, s, l }) => (l > 0.88 && l < 0.995 ? { h, s: Math.min(1, s * 1.4), l: l - 0.05 } : null),
};
const dark = {
  text: ({ h, s, l }) => {
    if (l < 0.12) return null; // texte sombre sur bouton clair
    if (s < 0.45 && l < 0.82) return { h, s: s * 0.8, l: 0.84 - (0.82 - l) * 0.25 };
    if (l < 0.75) return { h, s, l: Math.min(0.85, l * 1.18) };
    return null;
  },
  line: ({ h, s, l }) => (l < 0.4 ? { h, s, l: Math.min(0.5, l + 0.13) } : null),
  bg: ({ h, s, l }) => (l > 0.1 && l < 0.3 ? { h, s, l: l + 0.025 } : null),
};

// Mode clair : zones à fond sombre (menu de gauche, bandeau Responsables, info-bulles des
// graphiques, caméra, voile des fenêtres) : leurs textes s'éclaircissent comme en mode sombre
const ON_DARK =
  /\.sidebar|\.role-banner|\.chart-tooltip|\.webcam|\.modal-overlay|group-workspace|\.workspace|\.nav-label|\.nav-count|(^|\s)nav\b|\.brand(?![-\w])|\.help(?![-\w])|\.settings-link|\.profile(?![-\w])/;
const onDarkLight = { text: dark.text, line: () => null, bg: () => null };

// Toutes les déclarations de couleur des règles d'écran, dans leur ordre d'origine (comme les
// variantes de thème) : la règle qui gagnait avant gagne encore, seules les valeurs changent.
function contrastRules(files, blocks) {
  const outs = blocks.map(() => postcss.root());
  for (const f of files) {
    postcss.parse(fs.readFileSync(f, 'utf8')).walkRules((rule) => {
      for (let p = rule.parent; p; p = p.parent)
        if (p.type === 'atrule' && (/print/.test(p.params) || /keyframes/.test(p.name))) return;
      const per = blocks.map(() => []);
      rule.each((d) => {
        if (d.type !== 'decl') return;
        const role = roleOf(d.prop) || (d.prop.startsWith('--') ? 'var' : null);
        // Variables : seulement celles qui portent une couleur. Propriétés de couleur : toutes, même
        // sans couleur écrite (var(), transparent…), pour garder l'ordre des règles intact.
        if (!role || (role === 'var' && !/#|rgb|white|black/.test(d.value))) return;
        const fix = (blockMode, base) => {
          const mode = blockMode === light && ON_DARK.test(rule.selector) ? onDarkLight : blockMode;
          if (role === 'var') {
            // Variables : textes gris (--muted…) renforcés, traits (--line) aussi
            const k = /muted|ink|text|soft/i.test(d.prop)
              ? 'text'
              : /line|border/i.test(d.prop)
                ? 'line'
                : /^--bg$|surface/i.test(d.prop)
                  ? 'bg'
                  : null;
            return k ? mapColors(base, mode[k]) : base;
          }
          return mapColors(base, mode[role]);
        };
        const values = blocks.map((b) => {
          const themed = b.variant ? mapColors(d.value, b.variant) : d.value;
          return { themed, strong: fix(b.mode, themed) };
        });
        values.forEach((v, i) =>
          per[i].push(postcss.decl({ prop: d.prop, value: v.strong, important: d.important })),
        );
      });
      if (!per[0].length) return;
      blocks.forEach((b, i) => {
        const selector = b.scope(rule.selectors);
        if (!selector) return;
        let target = postcss.rule({ selector });
        per[i].forEach((d) => target.append(d));
        for (let p = rule.parent; p && p.type === 'atrule'; p = p.parent)
          if (!(p.name === 'media' && p.params === 'screen'))
            target = postcss.atRule({ name: p.name, params: p.params }).append(target);
        outs[i].append(target);
      });
    });
  }
  return outs.map((o) => o.toString());
}

const darkScope = (scope) => (selectors) => {
  const kept = selectors.filter((s) => s.trim().startsWith(DARK));
  return kept.length ? kept.map((s) => scope + s.trim().slice(DARK.length)).join(',\n') : null;
};
const lightScope = (scope) => (selectors) => {
  const kept = selectors.filter((s) => !s.includes("data-theme='dark'"));
  if (!kept.length) return null;
  return kept
    .map((s) => {
      s = s.trim();
      if (s.startsWith(':root')) return scope + s.slice(5);
      if (s === 'html' || s.startsWith('html ')) return scope + s.slice(4);
      return scope + ' ' + s;
    })
    .join(',\n');
};

const [violet, ardoise] = contrastRules(LIGHT_FILES, [
  { scope: lightScope(":root[data-theme='light']" + ON), mode: light },
  {
    scope: lightScope(":root[data-theme='light'][data-light='ardoise']" + ON),
    mode: light,
    variant: VARIANTS.ardoise,
  },
]);
const [minuit, graphite] = contrastRules(DARK_FILES, [
  { scope: darkScope(DARK + ON), mode: dark, variant: VARIANTS.minuit },
  {
    scope: darkScope(DARK + "[data-dark='graphite']" + ON),
    mode: dark,
    variant: VARIANTS.graphite,
  },
]);

fs.writeFileSync(
  OUT,
  [
    '/* Fichier généré par scripts/generate-theme-contrast.mjs : ne pas modifier.\n' +
      '   Mode « Contraste renforcé » (bouton Apparence → Lisibilité), par-dessus chaque thème.\n' +
      "   À l'écran seulement : l'impression reste en clair. */",
    '@media screen {',
    '/* ---- Clair Violet ---- */',
    violet,
    '/* ---- Clair Ardoise ---- */',
    ardoise,
    '/* ---- Sombre Minuit ---- */',
    minuit,
    '/* ---- Sombre Graphite ---- */',
    graphite,
    '}',
  ].join('\n') + '\n',
);
console.log('Contraste renforcé (Violet, Ardoise, Minuit, Graphite) → ' + OUT);
