'use client';
// Champs texte qui affichent la frappe tout de suite, même quand la page est lourde.
// Avec un champ classique, chaque lettre met à jour tout l'écran (liste des dossiers, compteurs…)
// et le texte s'affiche en décalé. Ici, le champ garde ce qui est tapé pour lui seul et ne
// transmet la valeur après une courte pause dans la frappe, en le quittant, ou avec Entrée
// (envoi du formulaire au clavier) : les alertes (doublon…) suivent sans ralentir la saisie.
// Une valeur changée par la page (formulaire vidé, prérempli) est reprise.
import { useEffect, useRef, useState } from 'react';
import type { InputHTMLAttributes, KeyboardEvent, TextareaHTMLAttributes } from 'react';
import { flushSync } from 'react-dom';

/** Pause dans la frappe après laquelle la valeur est transmise (ms) */
const PAUSE_MS = 300;

function useFastValue(value: string, onValue: (v: string) => void) {
  const [local, setLocal] = useState(value);
  const [prev, setPrev] = useState(value);
  // Dernière valeur transmise : son retour ne doit pas effacer ce qui a été tapé depuis
  const [sent, setSent] = useState(value);
  if (value !== prev) {
    setPrev(value);
    if (value !== sent) setLocal(value);
  }
  // Dernière fonction reçue, pour la transmission après la pause
  const send = useRef(onValue);
  useEffect(() => {
    send.current = onValue;
  });
  useEffect(() => {
    if (local === value) return;
    const t = setTimeout(() => {
      setSent(local);
      send.current(local);
    }, PAUSE_MS);
    return () => clearTimeout(t);
  }, [local, value]);
  const commit = () => {
    if (local === value) return;
    flushSync(() => {
      setSent(local);
      onValue(local);
    });
  };
  return { local, setLocal, commit };
}

type Base<T> = Omit<T, 'value' | 'onChange' | 'defaultValue'> & {
  value: string | undefined;
  onValue: (v: string) => void;
};

export function FastInput({
  value,
  onValue,
  onBlur,
  onKeyDown,
  ...rest
}: Base<InputHTMLAttributes<HTMLInputElement>>) {
  const { local, setLocal, commit } = useFastValue(value || '', onValue);
  return (
    <input
      {...rest}
      value={local}
      onChange={(e) => setLocal(e.target.value)}
      onBlur={(e) => {
        commit();
        onBlur?.(e);
      }}
      onKeyDown={(e: KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'Enter') commit();
        onKeyDown?.(e);
      }}
    />
  );
}

export function FastTextarea({
  value,
  onValue,
  onBlur,
  ...rest
}: Base<TextareaHTMLAttributes<HTMLTextAreaElement>>) {
  const { local, setLocal, commit } = useFastValue(value || '', onValue);
  return (
    <textarea
      {...rest}
      value={local}
      onChange={(e) => setLocal(e.target.value)}
      onBlur={(e) => {
        commit();
        onBlur?.(e);
      }}
    />
  );
}
