import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';

/*
  Clickable tiles. One opens at a time and its explanation appears under the grid,
  so the grid never jumps around.
  item = { title, tagline, body, example?, color? }
*/
export default function ConceptGrid({ items, accent = 'var(--accent)', columns }) {
  const [sel, setSel] = useState(null);
  const item = sel != null ? items[sel] : null;
  return (
    <div className="concepts" style={{ '--accent': accent }}>
      <div className="concept-tiles" style={columns ? { gridTemplateColumns: `repeat(auto-fill, minmax(${columns}, 1fr))` } : undefined}>
        {items.map((it, i) => (
          <button key={it.title} className={`concept-tile ${sel === i ? 'on' : ''}`} onClick={() => setSel(sel === i ? null : i)} aria-expanded={sel === i} style={it.color ? { '--tile': it.color } : undefined}>
            <span className="concept-title">{it.title}</span>
            <span className="concept-tag">{it.tagline}</span>
          </button>
        ))}
      </div>
      <AnimatePresence mode="wait">
        {item && (
          <motion.div key={sel} className="concept-detail" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.2 }}>
            <h4>{item.title}</h4>
            <div className="concept-body">{item.body}</div>
            {item.example && (
              <pre className="concept-example">
                <code>{item.example}</code>
              </pre>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
