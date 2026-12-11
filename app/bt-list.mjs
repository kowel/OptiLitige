// Plusieurs envois pour une même commande (11/12/2026) : à la création d'un litige, on peut
// saisir plusieurs BT (bons de transport) concernés par le litige, et les BT des autres envois
// de la commande, non concernés. Les BT concernés restent dans le champ « bt » du dossier
// (séparés par des virgules), qui sert déjà au suivi des colis, aux réclamations et à la
// recherche ; les autres vont dans « btOther ».

export const BT_MAX = 500;

/** Découpe un texte « BT1, BT2 ; BT3 » en liste de BT (sans doublon). */
export function splitBts(text) {
  const seen = new Set();
  return String(text || '')
    .split(/[,;\n]+/)
    .map((s) => s.trim())
    .filter((s) => s && !seen.has(s.toUpperCase()) && seen.add(s.toUpperCase()));
}

/** Liste de BT saisis un par un → texte enregistré dans le dossier (« BT1, BT2 »). */
export function joinBts(list) {
  return splitBts((list || []).join(','))
    .join(', ')
    .slice(0, BT_MAX);
}

/**
 * BT du formulaire de création. Une seule commande, un seul envoi : le champ « BT » tel quel.
 * Plusieurs envois : BT concernés et non concernés, saisis un par un.
 * @param {{ multiBt?: boolean, bt?: string, btList?: string[], btOtherList?: string[] }} form
 * @returns {{ bt: string, btOther: string }}
 */
export function formBts(form) {
  if (!form?.multiBt)
    return {
      bt: String(form?.bt || '')
        .trim()
        .slice(0, BT_MAX),
      btOther: '',
    };
  return { bt: joinBts(form.btList), btOther: joinBts(form.btOtherList) };
}
