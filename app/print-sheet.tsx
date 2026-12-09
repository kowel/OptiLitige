'use client';
import { createPortal } from 'react-dom';
import { recordSheet } from './record-sheet.mjs';
import type { Dossier, Member } from './types';

interface PrintSheetProps {
  record: Dossier;
  members: Member[];
  me: Member;
}

// Fiche récapitulative d'un dossier, pour l'impression (bouton « Imprimer »). Invisible à
// l'écran : seule la feuille d'impression l'affiche (voir .print-sheet dans globals.css).
// Même contenu que le PDF téléchargé (« Télécharger en PDF ») : app/record-sheet.mjs.
export default function PrintSheet({ record: r, members, me }: PrintSheetProps) {
  if (typeof document === 'undefined') return null;
  const s = recordSheet(r, { members, editor: me?.name });
  // Rendue directement dans <body> pour que la feuille d'impression masque tout le reste
  return createPortal(
    <div className="print-sheet" aria-hidden="true">
      <header className="ps-header">
        <div>
          <img src="/groupe-cybertek.png" alt="" className="ps-logo" />
          <p>OptiLitige · Fiche dossier</p>
        </div>
        <div className="ps-meta">
          <b>{s.ref}</b>
          <span>{s.edited}</span>
        </div>
      </header>
      <h1>{s.title}</h1>
      <p className="ps-status">
        Statut : <b>{s.status.status}</b>
        {s.status.rest}
      </p>

      <section className="ps-grid">
        {s.groups.map((g) => (
          <div key={g.title}>
            <h2>{g.title}</h2>
            {g.rows.map(([label, value]) => (
              <div className="ps-row" key={label}>
                <span>{label}</span>
                <b>{value}</b>
              </div>
            ))}
          </div>
        ))}
      </section>

      {s.description && (
        <section>
          <h2>Description du signalement</h2>
          <p className="ps-text">{s.description}</p>
        </section>
      )}

      {s.credits.length > 0 && (
        <section>
          <h2>Avoirs</h2>
          <table className="ps-table">
            <tbody>
              {s.credits.map((c) => (
                <tr key={c.id}>
                  {c.cells.map((cell, i) => (
                    <td key={i}>{cell}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {s.transport.length > 0 && (
        <section>
          <h2>Échanges avec le transporteur</h2>
          {s.transport.map((m) => (
            <div className="ps-entry" key={m.id}>
              <b>{m.head}</b>
              <small>{m.meta}</small>
              <p className="ps-text">{m.text}</p>
            </div>
          ))}
        </section>
      )}

      {s.comments.length > 0 && (
        <section>
          <h2>Échanges internes</h2>
          {s.comments.map((c) => (
            <div className="ps-entry" key={c.id}>
              <small>{c.meta}</small>
              <p className="ps-text">{c.text}</p>
            </div>
          ))}
        </section>
      )}

      <section>
        <h2>Chronologie</h2>
        <table className="ps-table">
          <tbody>
            {s.history.map(([when, text, author], i) => (
              <tr key={i}>
                <td>{when}</td>
                <td>{text}</td>
                <td>{author}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {s.files.length > 0 && (
        <section>
          <h2>Pièces jointes ({s.files.length})</h2>
          <ul className="ps-files">
            {s.files.map((f) => (
              <li key={f.id}>{f.line}</li>
            ))}
          </ul>
          {s.photos.length > 0 && (
            <div className="ps-photos">
              {s.photos.map((p) => (
                <figure key={p.id}>
                  <img src={p.url} alt={p.name} />
                  <figcaption>{p.name}</figcaption>
                </figure>
              ))}
            </div>
          )}
        </section>
      )}
    </div>,
    document.body,
  );
}
