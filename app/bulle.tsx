'use client';
// Thème « Bulle » (règles : app/bulle.mjs) : notes de musique et petits cœurs roses qui montent
// doucement, et Bulle, une petite boule rose au micro, qui passe en roulant toutes les 3 à 5
// minutes, chante quelques secondes (bonjour le premier passage du jour) puis repart.
// Réservé à une seule personne. Rien n'est cliquable, tout reste sous les fenêtres ; tout est
// retiré sur un autre onglet, en pause quand une fenêtre est ouverte, absent à l'impression.
import { useEffect, useMemo, useState } from 'react';
import {
  BULLE_EVENT,
  BULLE_HASH,
  BULLE_HELLO_KEY,
  BULLE_KEY,
  bulleEnabled,
  bulleInput,
} from './bulle.mjs';

function stored(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function store(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Stockage indisponible : sans conséquence
  }
}

async function sha256(text: string) {
  if (!globalThis.crypto?.subtle) return '';
  const data = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(data), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Thème Bulle : réservé à cette personne ? affiché ? et réglage */
export function useBulle(email: string | undefined) {
  const [owner, setOwner] = useState(false);
  const [choice, setChoice] = useState<string | null>(null);
  const [automated, setAutomated] = useState(true);
  useEffect(() => {
    let alive = true;
    sha256(bulleInput(email)).then((h) => alive && setOwner(h === BULLE_HASH));
    return () => {
      alive = false;
    };
  }, [email]);
  useEffect(() => {
    const update = () => {
      setChoice(stored(BULLE_KEY));
      setAutomated(!!navigator.webdriver);
    };
    update();
    window.addEventListener(BULLE_EVENT, update);
    window.addEventListener('storage', update);
    return () => {
      window.removeEventListener(BULLE_EVENT, update);
      window.removeEventListener('storage', update);
    };
  }, []);
  const on = bulleEnabled(choice, { owner, automated });
  const set = (value: boolean) => {
    store(BULLE_KEY, value ? 'on' : 'off');
    window.dispatchEvent(new Event(BULLE_EVENT));
  };
  return { owner: owner || choice === 'demo', on, set };
}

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

/** Une fenêtre est ouverte (création, clôture…) : les animations se mettent en pause */
function useModalOpen() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const t = setInterval(() => setOpen(!!document.querySelector('.modal-overlay')), 400);
    return () => clearInterval(t);
  }, []);
  return open;
}

const SYMBOLS = ['♪', '♫', '♥', '♬', '♪', '♥'];
const PINKS = ['#ff8fc0', '#f472b6', '#ffb3d1', '#e879a9', '#c084fc'];

/** Notes et cœurs qui montent du bas de l'écran */
function RisingNotes() {
  // Positions tirées une fois au montage (pas à chaque rendu)
  const [notes] = useState(() =>
    Array.from({ length: 14 }, (_, i) => ({
      left: 3 + Math.random() * 94,
      size: 14 + Math.random() * 14,
      duration: 11 + Math.random() * 9,
      delay: -Math.random() * 18,
      sway: (Math.random() < 0.5 ? -1 : 1) * (12 + Math.random() * 26),
      symbol: SYMBOLS[i % SYMBOLS.length],
      color: PINKS[i % PINKS.length],
    })),
  );
  return (
    <div className="bulle-notes">
      {notes.map((n, i) => (
        <span
          key={i}
          style={
            {
              left: n.left + '%',
              fontSize: n.size + 'px',
              color: n.color,
              animationDuration: n.duration + 's',
              animationDelay: n.delay.toFixed(1) + 's',
              '--sway': n.sway + 'px',
            } as React.CSSProperties
          }
        >
          {n.symbol}
        </span>
      ))}
    </div>
  );
}

/** Bulle : boule rose aux grands yeux, casque-micro et barrette en cœur (personnage original) */
function BulleArt({ asleep }: { asleep: boolean }) {
  return (
    <svg viewBox="0 0 120 120" className="bulle-art">
      <defs>
        <radialGradient id="bulle-body" cx="38%" cy="32%" r="70%">
          <stop offset="0" stopColor="#ffe1ee" />
          <stop offset="0.55" stopColor="#ffb3d1" />
          <stop offset="1" stopColor="#f48fb8" />
        </radialGradient>
      </defs>
      {/* Pieds */}
      <ellipse cx="42" cy="105" rx="13" ry="7" fill="#f48fb8" />
      <ellipse cx="78" cy="105" rx="13" ry="7" fill="#f48fb8" />
      {/* Corps */}
      <circle cx="60" cy="62" r="43" fill="url(#bulle-body)" stroke="#e57aa7" strokeWidth="2" />
      {/* Casque : arceau, écouteur, micro */}
      <path d="M22 50 Q60 0 98 50" fill="none" stroke="#7c3aed" strokeWidth="4" />
      <rect x="14" y="44" width="12" height="18" rx="5" fill="#7c3aed" />
      <path d="M22 62 Q26 82 44 84" fill="none" stroke="#7c3aed" strokeWidth="2.5" />
      <circle cx="46" cy="84" r="4.5" fill="#4c1d95" />
      {/* Barrette en cœur */}
      <path
        d="M84 22 C84 16 92 15 93 21 C94 15 102 16 101 22 C100 28 93 31 93 33 C92 31 85 28 84 22 Z"
        fill="#e11d74"
      />
      {/* Yeux */}
      {asleep ? (
        <>
          <path
            d="M37 56 Q45 62 53 56"
            fill="none"
            stroke="#3b2340"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <path
            d="M67 56 Q75 62 83 56"
            fill="none"
            stroke="#3b2340"
            strokeWidth="3"
            strokeLinecap="round"
          />
        </>
      ) : (
        <>
          <ellipse cx="45" cy="55" rx="9" ry="11" fill="#fff" />
          <ellipse cx="75" cy="55" rx="9" ry="11" fill="#fff" />
          <circle cx="46" cy="57" r="6" fill="#3b2340" />
          <circle cx="76" cy="57" r="6" fill="#3b2340" />
          <circle cx="48" cy="54" r="2.2" fill="#fff" />
          <circle cx="78" cy="54" r="2.2" fill="#fff" />
        </>
      )}
      {/* Joues */}
      <ellipse cx="33" cy="71" rx="7" ry="4" fill="#ff6fa5" opacity="0.55" />
      <ellipse cx="87" cy="71" rx="7" ry="4" fill="#ff6fa5" opacity="0.55" />
      {/* Bouche : chante (ouverte) ou dort (petite) */}
      {asleep ? (
        <ellipse cx="60" cy="76" rx="3" ry="2" fill="#a3245c" />
      ) : (
        <ellipse className="bulle-mouth" cx="60" cy="77" rx="6" ry="7" fill="#a3245c" />
      )}
    </svg>
  );
}

const LINES = [
  'La la laaa… ♪',
  'Tu gères ! ♥',
  'Encore un litige résolu ? ♪',
  'Une petite pause bientôt ? ♫',
  'Courage, on lâche rien ! ♥',
  'Do ré mi… dossier fini ! ♪',
];

type Visit = { id: number; phase: 'in' | 'sing' | 'out'; line: string; asleep: boolean };

/** Visites de Bulle en bas à droite de l'écran */
function BulleVisit({ firstName, paused }: { firstName: string; paused: boolean }) {
  const [visit, setVisit] = useState<Visit | null>(null);
  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = [];
    let n = 0;
    const later = (fn: () => void, ms: number) => timers.push(setTimeout(fn, ms));
    const schedule = (delay: number) =>
      later(() => {
        if (document.hidden || document.querySelector('.modal-overlay')) return schedule(20000);
        n += 1;
        const today = new Date().toDateString();
        const hello = stored(BULLE_HELLO_KEY) !== today;
        if (hello) store(BULLE_HELLO_KEY, today);
        // Une visite sur quatre, Bulle s'endort en chantant (Zzz…)
        const asleep = !hello && n % 4 === 0;
        const line = hello
          ? 'Bonjour ' + firstName + ' ! ♪'
          : asleep
            ? 'Zzz…'
            : LINES[Math.floor(Math.random() * LINES.length)];
        const id = n;
        setVisit({ id, phase: 'in', line, asleep });
        later(() => setVisit((v) => (v?.id === id ? { ...v, phase: 'sing' } : v)), 1200);
        later(() => setVisit((v) => (v?.id === id ? { ...v, phase: 'out' } : v)), 8200);
        later(() => setVisit((v) => (v?.id === id ? null : v)), 9500);
        // Prochaine visite dans 3 à 5 minutes
        schedule(180000 + Math.random() * 120000);
      }, delay);
    schedule(5000);
    return () => timers.forEach(clearTimeout);
  }, [firstName]);
  if (!visit) return null;
  return (
    <div
      key={visit.id}
      className={
        'bulle-visit ' + visit.phase + (visit.asleep ? ' asleep' : '') + (paused ? ' paused' : '')
      }
    >
      {visit.phase === 'sing' && <span className="bulle-say">{visit.line}</span>}
      <div className="bulle-body">
        {visit.phase === 'sing' &&
          (visit.asleep ? (
            <span className="bulle-zzz">
              <i>z</i>
              <i>z</i>
              <i>Z</i>
            </span>
          ) : (
            <span className="bulle-sing">
              <i>♪</i>
              <i>♫</i>
              <i>♥</i>
            </span>
          ))}
        <BulleArt asleep={visit.asleep && visit.phase === 'sing'} />
      </div>
    </div>
  );
}

export default function BulleLayer({ email, name }: { email?: string; name?: string }) {
  const { on } = useBulle(email);
  const visible = usePageVisible();
  const modal = useModalOpen();
  const firstName = useMemo(
    () =>
      String(name || '')
        .trim()
        .split(/\s+/)[0] || '',
    [name],
  );
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const q = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(q.matches);
    update();
    q.addEventListener('change', update);
    return () => q.removeEventListener('change', update);
  }, []);
  if (!on || !visible || reduced) return null;
  return (
    <div className={'bulle' + (modal ? ' paused' : '')} aria-hidden="true">
      <RisingNotes />
      <BulleVisit firstName={firstName} paused={modal} />
    </div>
  );
}
