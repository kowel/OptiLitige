// Génère app/theme-contrast.generated.css : le mode « Contraste renforcé » (bouton Apparence →
// Lisibilité), au choix de chaque agent et par-dessus n'importe quel thème (Violet, Ardoise,
// Minuit, Graphite), dont il garde la couleur d'accent. Pour les personnes qui distinguent mal
// les gris sur gris (04/12/2026, revu le 08/12/2026) :
//  - deux niveaux de texte seulement : l'essentiel (gris foncés d'origine) presque noir, le
//    secondaire (gris clairs d'origine : aides, sous-lignes) en gris clair neutre, lisible ;
//  - gris neutres partout : plus de voile lavande sur les fonds, bandeaux et traits ;
//  - traits (bordures, séparateurs) gris franc.
// Le reste (libellés en gras, titres, cadres, champs, listes) est écrit à la main dans
// app/theme-contrast.css. À relancer après une modification des couleurs (pnpm run theme:dark).
//
// Chaque bloc reprend les déclarations de couleur du thème, avec un sélecteur plus précis
// (fichier chargé après les thèmes).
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
const GRIS = 228; // teinte des gris neutres (très légèrement froide)
const light = {
  text: ({ h, s, l }) => {
    if (l > 0.93) return null; // texte blanc des boutons
    if (s < 0.45 && l > 0.2)
      return l < 0.45
        ? { h: GRIS, s: 0.03, l: 0.13 + (l - 0.13) * 0.3 } // essentiel : presque noir
        : { h: GRIS, s: 0.03, l: 0.5 }; // secondaire : gris clair neutre
    if (l > 0.3) return { h, s: Math.min(1, s * 1.05), l: Math.min(l, 0.5) * 0.8 };
    return null;
  },
  line: ({ h, s, l }) => {
    if (s < 0.5 && l > 0.7) return { h: GRIS, s: 0.13, l: 0.82 };
    return l > 0.75 ? { h, s, l: l - 0.1 } : null;
  },
  // Fonds : blanc cassé et gris clair neutres à la place des teintes lavande
  bg: ({ s, l }) => {
    if (l >= 0.999) return null;
    if (l > 0.965) return { h: GRIS, s: 0.25, l: 0.972 };
    if (l > 0.86 && s < 0.6) return { h: GRIS, s: 0.16, l: 0.945 };
    return null;
  },
};
const dark = {
  text: ({ h, s, l }) => {
    if (l < 0.12) return null; // texte sombre sur bouton clair
    if (s < 0.45)
      return l > 0.6
        ? { h, s: s * 0.3, l: 0.93 } // essentiel : presque blanc
        : l > 0.25
          ? { h, s: s * 0.3, l: 0.68 } // secondaire : gris clair
          : null;
    if (l < 0.75) return { h, s, l: Math.min(0.85, l * 1.15) };
    return null;
  },
  line: ({ h, s, l }) =>
    s < 0.5 && l < 0.4 ? { h, s: s * 0.5, l: Math.min(0.45, Math.max(0.34, l + 0.12)) } : null,
  bg: () => null,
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
