'use client';
// Conclusion du litige en deux questions : « Le litige est-il fondé ? » puis, s'il l'est,
// « Ce qui s'est vraiment passé ». Les deux réponses remplissent le seul champ « résultat »
// (outcome) : voir app/outcomes.mjs. Utilisé dans le bloc Conclusion de la fiche et dans la
// fenêtre « Clôturer ».
import { useState } from 'react';
import { foundedChoice, natureFor, splitOutcomes } from './outcomes.mjs';

export default function ConclusionFields({
  outcome,
  type,
  outcomes,
  canEdit,
  required,
  onOutcome,
}: {
  outcome?: string;
  /** Type déclaré à l'ouverture : proposé comme nature quand le litige est fondé */
  type?: string;
  outcomes: string[];
  canEdit: boolean;
  /** Réponses obligatoires (passage en « Résolu ») */
  required?: boolean;
  onOutcome: (outcome: string) => void;
}) {
  const { notFounded, natures } = splitOutcomes(outcomes);
  // Résultat ancien hors liste : gardé tel quel, du bon côté
  const current = String(outcome || '').trim();
  const choice = foundedChoice(current);
  if (choice && choice !== 'oui' && !notFounded.includes(current)) notFounded.push(current);
  if (choice === 'oui' && !natures.includes(current)) natures.push(current);
  // « Oui, fondé » choisi sans nature encore : retenu ici le temps de choisir la nature
  const [pendingYes, setPendingYes] = useState(false);
  const shown = choice || (pendingYes ? 'oui' : '');
  return (
    <>
      <label>
        Le litige est-il fondé ?{required ? ' *' : ''}
        <select
          disabled={!canEdit}
          required={required}
          value={shown}
          onChange={(e) => {
            const v = e.target.value;
            if (v === 'oui') {
              setPendingYes(true);
              onOutcome(choice === 'oui' ? current : natureFor(type, natures));
            } else {
              setPendingYes(false);
              onOutcome(v);
            }
          }}
        >
          <option value="">À qualifier</option>
          <option value="oui">Oui, le litige est fondé</option>
          {notFounded.map((o) => (
            <option key={o} value={o}>
              Non : {o.charAt(0).toLowerCase() + o.slice(1)}
            </option>
          ))}
        </select>
      </label>
      {shown === 'oui' && (
        <label>
          Ce qui s’est vraiment passé{required ? ' *' : ''}
          <select
            disabled={!canEdit}
            required={required}
            value={choice === 'oui' ? current : ''}
            onChange={(e) => onOutcome(e.target.value)}
          >
            <option value="">Choisir…</option>
            {natures.map((o) => (
              <option key={o}>{o}</option>
            ))}
          </select>
          <small className="field-note">
            Proposé d’après le type déclaré ({type || 'non renseigné'}) ; changez-le si le litige
            était en réalité autre chose.
          </small>
        </label>
      )}
    </>
  );
}
