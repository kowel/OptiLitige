'use client';
// Décorations de Noël (règles : app/christmas.mjs) : guirlande lumineuse en haut de l'écran avec
// flocons qui tombent (cristaux pour les plus gros) et traîneau du Père Noël
// qui traverse le haut de l'écran de temps en temps, avec sa traînée d'étoiles et une banderole
// (compte à rebours jusqu'à Noël).
// Rien n'est cliquable (les clics passent au travers) et tout reste sous les fenêtres et le
// panneau des notifications. Mouvements réduits demandés par Windows : guirlande seule, fixe.
// Tout s'arrête quand l'agent est sur un autre onglet, et la neige quand une fenêtre est ouverte.
import { useEffect, useRef, useState } from 'react';
import {
  NOEL_EVENT,
  NOEL_KEY,
  daysUntilChristmas,
  inChristmasSeason,
  noelEnabled,
} from './christmas.mjs';

function readStored() {
  try {
    return localStorage.getItem(NOEL_KEY);
  } catch {
    return null;
  }
}

/** Décorations affichées sur cet ordinateur, saison en cours, et réglage */
export function useNoel(): { on: boolean; season: boolean; set: (on: boolean) => void } {
  const [state, setState] = useState({ on: false, season: false });
  useEffect(() => {
    const update = () => {
      const season = inChristmasSeason();
      setState({
        season,
        on: noelEnabled(readStored(), { season, automated: !!navigator.webdriver }),
      });
    };
    update();
    window.addEventListener(NOEL_EVENT, update);
    window.addEventListener('storage', update);
    return () => {
      window.removeEventListener(NOEL_EVENT, update);
      window.removeEventListener('storage', update);
    };
  }, []);
  const set = (on: boolean) => {
    try {
      localStorage.setItem(NOEL_KEY, on ? 'on' : 'off');
    } catch {
      // Stockage indisponible : le choix vaut pour cette page seulement
    }
    window.dispatchEvent(new Event(NOEL_EVENT));
  };
  return { ...state, set };
}

function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const q = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(q.matches);
    update();
    q.addEventListener('change', update);
    return () => q.removeEventListener('change', update);
  }, []);
  return reduced;
}

/** Page visible : faux quand l'agent est sur un autre onglet ou a réduit la fenêtre */
function usePageVisible() {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const update = () => setVisible(!document.hidden);
    update();
    document.addEventListener('visibilitychange', update);
    return () => document.removeEventListener('visibilitychange', update);
  }, []);
  return visible;
}

const BULB_COLORS = ['#ff5f6d', '#ffd166', '#4cc9f0', '#7bd389', '#c77dff'];
const BULB_STEP = 54;

function Garland() {
  const [count, setCount] = useState(0);
  useEffect(() => {
    const update = () => setCount(Math.ceil(window.innerWidth / BULB_STEP) + 1);
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);
  return (
    <div className="noel-garland">
      {Array.from({ length: count }, (_, i) => (
        <span
          key={i}
          className="noel-bulb"
          style={
            {
              '--bulb': BULB_COLORS[i % BULB_COLORS.length],
              animationDelay: ((i * 0.37) % 2.2).toFixed(2) + 's',
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
}

interface Flake {
  x: number;
  y: number;
  r: number;
  speed: number;
  sway: number;
  phase: number;
  spin: number;
  angle: number;
}

function Snow() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext('2d');
    if (!el || !ctx) return;
    let flakes: Flake[] = [];
    let width = 0,
      height = 0,
      frame = 0,
      last = performance.now(),
      // En pause quand une fenêtre est ouverte (création, clôture…) : la saisie reste fluide
      paused = false,
      cleared = false;
    const check = setInterval(() => {
      paused = !!document.querySelector('.modal-overlay');
    }, 400);
    const make = (anywhere: boolean): Flake => {
      const r = Math.random() < 0.18 ? 3 + Math.random() * 2.5 : 0.8 + Math.random() * 1.9;
      return {
        x: Math.random() * width,
        y: anywhere ? Math.random() * height : -10,
        r,
        // Les gros flocons, plus proches, tombent un peu plus vite
        speed: 14 + r * 9 + Math.random() * 12,
        sway: 10 + Math.random() * 22,
        phase: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 0.6,
        angle: Math.random() * Math.PI,
      };
    };
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      el.width = width * dpr;
      el.height = height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const wanted = Math.round(Math.min(90, (width * height) / 22000));
      flakes = Array.from({ length: wanted }, () => make(true));
    };
    const crystal = (f: Flake) => {
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.rotate(f.angle);
      ctx.lineWidth = 1.1;
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let k = 0; k < 6; k++) {
        ctx.rotate(Math.PI / 3);
        ctx.moveTo(0, 0);
        ctx.lineTo(0, f.r * 1.6);
        // Petites branches
        ctx.moveTo(0, f.r * 0.9);
        ctx.lineTo(f.r * 0.45, f.r * 1.25);
        ctx.moveTo(0, f.r * 0.9);
        ctx.lineTo(-f.r * 0.45, f.r * 1.25);
      }
      ctx.stroke();
      ctx.restore();
    };
    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      if (paused) {
        if (!cleared) ctx.clearRect(0, 0, width, height);
        cleared = true;
        last = now;
        return;
      }
      cleared = false;
      // 30 images par seconde suffisent pour la neige
      if (now - last < 32) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const dark = document.documentElement.dataset.theme === 'dark';
      // Clair : flocons bleu lavande (le blanc ne se verrait pas sur fond clair)
      const color = dark ? '255, 255, 255' : '150, 140, 205';
      ctx.clearRect(0, 0, width, height);
      for (const f of flakes) {
        f.y += f.speed * dt;
        f.phase += dt * 0.9;
        f.angle += f.spin * dt;
        const x = f.x + Math.sin(f.phase) * f.sway;
        if (f.y > height + 10) Object.assign(f, make(false));
        const alpha = dark ? 0.35 + f.r * 0.1 : 0.3 + f.r * 0.08;
        ctx.fillStyle = ctx.strokeStyle = 'rgba(' + color + ',' + Math.min(alpha, 0.85) + ')';
        if (f.r >= 3) crystal({ ...f, x });
        else {
          ctx.beginPath();
          ctx.arc(x, f.y, f.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    };
    resize();
    frame = requestAnimationFrame(draw);
    window.addEventListener('resize', resize);
    return () => {
      cancelAnimationFrame(frame);
      clearInterval(check);
      window.removeEventListener('resize', resize);
    };
  }, []);
  return <canvas ref={canvas} className="noel-snow" />;
}

/** Traîneau et rennes (silhouette), le Père Noël en rouge */
function SleighArt() {
  const reindeer = (x: number, lift: number) => (
    <g transform={'translate(' + x + ' ' + lift + ')'}>
      {/* Corps, cou, tête */}
      <ellipse cx="22" cy="40" rx="17" ry="7.5" />
      <path d="M35 37 Q41 28 44 20 L49 21 Q47 31 40 41 Z" />
      <path d="M43 16 Q50 14 56 18 Q55 22 49 23 Q45 23 43 20 Z" />
      <circle cx="56.5" cy="18.5" r="1.7" className="noel-nose" />
      {/* Bois */}
      <path
        d="M45 16 L41 6 M41 6 L37 4 M41 6 L42 1 M47 15 L49 5 M49 5 L53 2 M49 5 L47 1"
        className="noel-line"
      />
      {/* Pattes au galop */}
      <path d="M10 45 L3 53 M14 46 L12 56 M31 45 L38 53 M34 44 L44 49" className="noel-line" />
      {/* Queue */}
      <path d="M6 37 L1 34" className="noel-line" />
    </g>
  );
  return (
    <svg viewBox="0 0 300 74" className="noel-sleigh-art">
      {/* Rênes */}
      <path d="M96 40 Q140 52 176 38 M140 47 Q190 56 236 38" className="noel-rein" />
      {reindeer(170, 0)}
      {reindeer(232, -4)}
      {/* Père Noël : bonnet, tête, manteau */}
      <path d="M44 22 L56 8 L62 22 Z" className="noel-red" />
      <circle cx="57" cy="7" r="2.6" className="noel-white" />
      <circle cx="53" cy="27" r="6.5" className="noel-skin" />
      <path d="M43 30 Q53 24 64 30 L66 44 L41 44 Z" className="noel-red" />
      {/* Hotte de cadeaux */}
      <circle cx="28" cy="31" r="12" />
      <rect x="22" y="15" width="11" height="9" rx="1.5" className="noel-gift" />
      {/* Traîneau et patin */}
      <path d="M14 38 L84 38 Q96 38 100 26 L106 27 Q102 52 82 54 L22 54 Q12 54 14 38 Z" />
      <path d="M8 63 L92 63 Q106 63 106 54" className="noel-line" />
      <path d="M30 54 L28 63 M76 54 L78 63" className="noel-line" />
    </svg>
  );
}

/** Dernier passage du traîneau et nombre de passages (gardés quand l'agent change d'onglet) */
let lastFlight = 0;
let flights = 0;
/** Durée de la traversée (animation noel-fly, 16 s) */
const FLIGHT_MS = 16500;
/** Écart entre deux passages : 1 à 2 minutes */
const nextGap = () => 60000 + Math.random() * 60000;

function Sleigh() {
  const [flight, setFlight] = useState<{ id: number; top: number; rtl: boolean } | null>(null);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let done: ReturnType<typeof setTimeout>;
    const schedule = (delay: number) => {
      timer = setTimeout(() => {
        // Pas de passage quand l'onglet est caché ou qu'une fenêtre est ouverte : on réessaie
        // dans 10 s (il passe dès que la fenêtre est refermée)
        if (document.hidden || document.querySelector('.modal-overlay')) return schedule(10000);
        flights += 1;
        lastFlight = Date.now();
        const id = flights;
        setFlight({ id, top: 6 + Math.random() * 9, rtl: id % 2 === 0 });
        // Retiré une fois la traversée finie (sans attendre la fin de l'animation, qui peut ne
        // pas être signalée si l'onglet passe en arrière-plan)
        clearTimeout(done);
        done = setTimeout(() => setFlight((f) => (f?.id === id ? null : f)), FLIGHT_MS);
        schedule(nextGap());
      }, delay);
    };
    // Premier passage 6 s après l'ouverture ; au retour sur l'onglet, 4 s après si le dernier
    // passage date d'au moins 1 minute, sinon à la fin de cette minute
    schedule(lastFlight ? Math.max(4000, lastFlight + 60000 - Date.now()) : 6000);
    return () => {
      clearTimeout(timer);
      clearTimeout(done);
    };
  }, []);
  if (!flight) return null;
  // Banderole tirée derrière le traîneau : le compte à rebours
  const days = daysUntilChristmas();
  const banner =
    days === null
      ? 'Bonne année !'
      : days === 0
        ? 'Joyeux Noël !'
        : days === 1
          ? 'Noël demain !'
          : 'J-' + days + ' avant Noël';
  return (
    <div
      key={flight.id}
      className={'noel-sleigh' + (flight.rtl ? ' rtl' : '')}
      style={{ top: flight.top + 'vh' }}
    >
      <span className="noel-banner">{banner}</span>
      <div className="noel-sleigh-bob">
        <span className="noel-trail" />
        <SleighArt />
      </div>
    </div>
  );
}

export default function ChristmasLayer() {
  const { on } = useNoel();
  const reduced = useReducedMotion();
  // Autre onglet ou fenêtre réduite : aucune décoration, donc aucune animation qui tourne
  const visible = usePageVisible();
  if (!on || !visible) return null;
  return (
    <div className="noel" aria-hidden="true">
      <Garland />
      {!reduced && (
        <>
          <Snow />
          <Sleigh />
        </>
      )}
    </div>
  );
}
