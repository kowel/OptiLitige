'use client';
import { Plus, X } from 'lucide-react';

// Liste de BT saisis un par un (création d'un litige, plusieurs envois : app/bt-list.mjs)
export default function BtListField({
  label,
  values,
  onChange,
  required = false,
  addLabel,
  note,
}: {
  label: string;
  values: string[];
  onChange: (values: string[]) => void;
  /** Le premier BT doit être renseigné */
  required?: boolean;
  addLabel: string;
  note?: string;
}) {
  const list = values.length ? values : [''];
  const set = (i: number, v: string) => onChange(list.map((x, j) => (j === i ? v : x)));
  return (
    <div className="bt-list span2" role="group" aria-label={label}>
      <span className="bt-list-label">
        {label}
        {required ? ' *' : ''}
      </span>
      {list.map((v, i) => (
        <div className="bt-list-row" key={i}>
          <input
            aria-label={label + ' ' + (i + 1)}
            required={required && i === 0}
            maxLength={100}
            value={v}
            placeholder={'BT ' + (i + 1)}
            onChange={(e) => set(i, e.target.value)}
          />
          {list.length > 1 && (
            <button
              type="button"
              className="bt-list-remove"
              title="Retirer ce BT"
              aria-label={'Retirer le BT ' + (i + 1)}
              onClick={() => onChange(list.filter((_, j) => j !== i))}
            >
              <X size={15} />
            </button>
          )}
        </div>
      ))}
      <button
        type="button"
        className="secondary bt-list-add"
        onClick={() => onChange([...list, ''])}
      >
        <Plus size={14} /> {addLabel}
      </button>
      {note && <small className="field-note">{note}</small>}
    </div>
  );
}
