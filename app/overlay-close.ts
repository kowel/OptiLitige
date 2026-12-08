import type { MouseEvent } from 'react';

// Fermer une fenêtre en cliquant sur le voile autour (08/12/2026) : seulement si le clic commence
// ET finit sur le voile, et nettement en dehors de la fenêtre. Un clic commencé dans la fenêtre
// (sélection de texte, glisser depuis un champ) puis relâché dehors ne ferme plus la fenêtre, et
// une marge de sécurité tout autour de la zone blanche ne ferme pas non plus.
// Usage : <div className="modal-overlay" {...closeOnOverlay(() => setOpen(''))}>
export const OVERLAY_MARGIN = 24; // px autour de la fenêtre qui comptent comme « dedans »

function farOutside(e: MouseEvent<HTMLElement>) {
  if (e.target !== e.currentTarget) return false; // dans la fenêtre elle-même
  const box = e.currentTarget.firstElementChild?.getBoundingClientRect();
  if (!box) return true;
  const m = OVERLAY_MARGIN;
  const near =
    e.clientX >= box.left - m &&
    e.clientX <= box.right + m &&
    e.clientY >= box.top - m &&
    e.clientY <= box.bottom + m;
  return !near;
}

export function closeOnOverlay(close: () => void) {
  return {
    onMouseDown: (e: MouseEvent<HTMLElement>) => {
      e.currentTarget.dataset.downOnOverlay = farOutside(e) ? '1' : '';
    },
    onClick: (e: MouseEvent<HTMLElement>) => {
      const started = e.currentTarget.dataset.downOnOverlay === '1';
      e.currentTarget.dataset.downOnOverlay = '';
      if (started && farOutside(e)) close();
    },
  };
}
