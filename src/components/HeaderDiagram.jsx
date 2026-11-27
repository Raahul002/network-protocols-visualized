import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';

/*
  RFC-style packet header drawing. Each row is (usually) 32 bits wide.
  field = { name, short?, bits, desc, example?, variable? }
  Click a field to learn what it does.
*/
export default function HeaderDiagram({ title, rows, totalBytes, ruler = true, accent = 'var(--accent)', note }) {
  const [sel, setSel] = useState(null);
  const all = rows.flat();
  const field = sel != null ? all[sel] : null;
  let k = -1;

  return (
    <div className="hdr" style={{ '--accent': accent }}>
      <div className="hdr-top">
        <h4>{title}</h4>
        {totalBytes && <span className="hdr-size">{totalBytes}</span>}
      </div>
      <div className="hdr-scroll">
        <div className="hdr-grid">
          {ruler && (
            <div className="hdr-ruler" aria-hidden="true">
              {Array.from({ length: 32 }, (_, i) => (
                <span key={i}>{i % 8 === 0 || i === 31 ? i : ''}</span>
              ))}
            </div>
          )}
          {rows.map((row, ri) => (
            <div className="hdr-row" key={ri}>
              {row.map((f) => {
                k += 1;
                const idx = k;
                const tiny = f.bits <= 2;
                return (
                  <button
                    key={idx}
                    className={`hdr-field ${sel === idx ? 'on' : ''} ${f.variable ? 'var' : ''} ${tiny ? 'tiny' : ''}`}
                    style={{ flexGrow: f.bits, flexBasis: 0 }}
                    onClick={() => setSel(sel === idx ? null : idx)}
                    aria-pressed={sel === idx}
                    title={f.name}
                  >
                    <span className="hdr-name">{tiny ? f.short || f.name : f.name}</span>
                    {!tiny && <span className="hdr-bits">{f.variable ? 'variable' : `${f.bits} bit${f.bits > 1 ? 's' : ''}`}</span>}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>
      <AnimatePresence mode="wait">
        {field ? (
          <motion.div key={sel} className="hdr-detail" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}>
            <div className="hdr-detail-title">
              <strong>{field.name}</strong>
              <span>{field.variable ? 'variable length' : `${field.bits} bit${field.bits > 1 ? 's' : ''}`}</span>
            </div>
            <p>{field.desc}</p>
            {field.example && (
              <p className="hdr-example">
                Example: <code>{field.example}</code>
              </p>
            )}
          </motion.div>
        ) : (
          <motion.p key="hint" className="hdr-hint" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            {note || 'Click any field to see what it does.'}
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}
