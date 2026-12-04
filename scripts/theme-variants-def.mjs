// Variantes de couleurs des thèmes (Minuit, Graphite, Ardoise), partagées par
// generate-theme-variants.mjs et generate-theme-contrast.mjs
const inBrand = (h, s) => s > 0.02 && h >= 205 && h <= 300;
const darkBrand = (h, s) => inBrand(h, s) || (s > 0.02 && h >= 180 && h < 205);
const isAccent = (s, l) => s > 0.4 && l > 0.3;

export const VARIANTS = {
  minuit: ({ h, s, l }) => {
    if (!darkBrand(h, s)) return null;
    if (isAccent(s, l)) return { h: h - 8, s: Math.min(1, s * 1.1), l: Math.min(0.85, l * 1.03) };
    return { h: 226, s: Math.min(0.45, s * 1.15), l: l < 0.4 ? l * 0.62 : l };
  },
  graphite: ({ h, s, l }) => {
    if (!darkBrand(h, s)) return null;
    if (isAccent(s, l)) return { h, s, l };
    return { h: 235, s: Math.min(s, 0.3) * 0.22, l: l < 0.4 ? l * 0.78 : l };
  },
  ardoise: ({ h, s, l }) => {
    if (!inBrand(h, s)) return null;
    if (s > 0.45 && l > 0.3 && l < 0.8) return { h: 232, s: s * 0.8, l: l * 0.92 };
    // gris des textes secondaires un peu plus foncés : au moins aussi lisibles qu'en violet
    return { h: 222, s: s * 0.35, l: l > 0.45 && l < 0.8 ? l * 0.9 : l };
  },
};
