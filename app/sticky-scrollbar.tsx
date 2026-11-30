'use client';
import { useEffect, useRef, useState } from 'react';

// Barre de défilement gauche-droite toujours visible en bas de l'écran, pour les tableaux plus
// larges que l'écran (écran vertical, fenêtre étroite) : sans elle, la barre du tableau n'apparaît
// qu'en bas de la liste. Elle suit le tableau (.table-scroll) visible à l'écran dont le bas est
// caché, et disparaît quand le tableau tient en largeur ou que sa propre barre est visible.
type Target = { el: HTMLElement; left: number; width: number; inner: number };

function findTarget(): Target | null {
  const vh = window.innerHeight;
  for (const el of Array.from(document.querySelectorAll<HTMLElement>('.table-scroll'))) {
    if (el.scrollWidth <= el.clientWidth + 1) continue;
    const r = el.getBoundingClientRect();
    // Tableau à l'écran, mais son bas (et donc sa barre) sous le bord de la fenêtre
    if (r.top < vh - 40 && r.bottom > vh) {
      // Positions de l'écran ramenées à l'agrandissement de la page (--ui-zoom sur html)
      const zoom = parseFloat(getComputedStyle(document.documentElement).zoom) || 1;
      return { el, left: r.left / zoom, width: el.clientWidth, inner: el.scrollWidth };
    }
  }
  return null;
}

export default function StickyScrollbar() {
  const bar = useRef<HTMLDivElement>(null);
  const target = useRef<HTMLElement | null>(null);
  const syncing = useRef(false);
  const [box, setBox] = useState<{ left: number; width: number; inner: number } | null>(null);

  useEffect(() => {
    let frame = 0;
    const follow = () => {
      if (!target.current || !bar.current || syncing.current) return;
      syncing.current = true;
      bar.current.scrollLeft = target.current.scrollLeft;
      requestAnimationFrame(() => (syncing.current = false));
    };
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const t = findTarget();
        if (target.current !== (t?.el ?? null)) {
          target.current?.removeEventListener('scroll', follow);
          target.current = t?.el ?? null;
          target.current?.addEventListener('scroll', follow, { passive: true });
        }
        setBox((b) =>
          !t
            ? null
            : b && b.left === t.left && b.width === t.width && b.inner === t.inner
              ? b
              : { left: t.left, width: t.width, inner: t.inner },
        );
        follow();
      });
    };
    update();
    window.addEventListener('scroll', update, { passive: true, capture: true });
    window.addEventListener('resize', update);
    // Contenu qui change sans défilement (filtres, onglets, menu replié qui s'ouvre…)
    const timer = window.setInterval(update, 800);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', update, { capture: true });
      window.removeEventListener('resize', update);
      window.clearInterval(timer);
      target.current?.removeEventListener('scroll', follow);
    };
  }, []);

  // La barre suit le tableau dès qu'elle réapparaît
  useEffect(() => {
    if (box && bar.current && target.current) bar.current.scrollLeft = target.current.scrollLeft;
  }, [box]);

  if (!box) return null;
  return (
    <div
      ref={bar}
      className="sticky-scrollbar"
      aria-hidden="true"
      style={{ left: box.left, width: box.width }}
      onScroll={(e) => {
        if (!target.current || syncing.current) return;
        syncing.current = true;
        target.current.scrollLeft = e.currentTarget.scrollLeft;
        requestAnimationFrame(() => (syncing.current = false));
      }}
    >
      <div style={{ width: box.inner, height: 1 }} />
    </div>
  );
}
