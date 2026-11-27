import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Copy, Check, Lightbulb, AlertTriangle, Info, HelpCircle } from 'lucide-react';

/** Top of every lesson: big condensed title, plain-language one-liner, and what it builds on. */
export function LessonHeader({ num, title, oneLiner, builds, children }) {
  return (
    <header className="lesson-head">
      {num != null && <div className="lesson-num">Lesson {num}</div>}
      <h1>{title}</h1>
      <p className="one-liner">{oneLiner}</p>
      {builds && (
        <p className="builds">
          Builds on:{' '}
          {builds.map((b, i) => (
            <span key={b.id}>
              <a href={`#/${b.id}`}>{b.label}</a>
              {i < builds.length - 1 ? ', ' : ''}
            </span>
          ))}
        </p>
      )}
      {children}
    </header>
  );
}

export function Section({ id, title, intro, children, wide }) {
  return (
    <section className={`section ${wide ? 'wide' : ''}`} id={id}>
      <h2>{title}</h2>
      {intro && <div className="section-intro">{intro}</div>}
      {children}
    </section>
  );
}

/** Real-world comparison box. */
export function Analogy({ title = 'Think of it like this', children, icon = '💡' }) {
  return (
    <aside className="analogy">
      <div className="analogy-icon" aria-hidden="true">{icon}</div>
      <div>
        <h3>{title}</h3>
        <div className="analogy-body">{children}</div>
      </div>
    </aside>
  );
}

const CALLOUT_ICONS = { tip: Lightbulb, warn: AlertTriangle, info: Info, ask: HelpCircle };
export function Callout({ kind = 'info', title, children }) {
  const Icon = CALLOUT_ICONS[kind] || Info;
  return (
    <div className={`callout ${kind}`}>
      <Icon size={18} className="callout-icon" aria-hidden="true" />
      <div>
        {title && <strong className="callout-title">{title}</strong>}
        <div>{children}</div>
      </div>
    </div>
  );
}

export function Chip({ children, color, onClick, active, title }) {
  const Tag = onClick ? 'button' : 'span';
  return (
    <Tag className={`chip ${active ? 'active' : ''} ${onClick ? 'clickable' : ''}`} style={color ? { '--chip': color } : undefined} onClick={onClick} title={title}>
      {children}
    </Tag>
  );
}

export function Segmented({ options, value, onChange, label, size }) {
  return (
    <div className={`segmented ${size || ''}`} role="radiogroup" aria-label={label}>
      {options.map((o) => {
        const v = typeof o === 'object' ? o.value : o;
        const l = typeof o === 'object' ? o.label : o;
        return (
          <button key={String(v)} role="radio" aria-checked={value === v} className={value === v ? 'on' : ''} onClick={() => onChange(v)} style={o.color ? { '--seg': o.color } : undefined}>
            {l}
          </button>
        );
      })}
    </div>
  );
}

export function Code({ children, lang, title }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(children);
      setCopied(true);
      setTimeout(() => setCopied(false), 1400);
    } catch {
      /* clipboard may be blocked */
    }
  };
  return (
    <div className="code">
      <div className="code-bar">
        <span>{title || lang}</span>
        <button className="icon-btn" onClick={copy} aria-label="Copy code">
          {copied ? <Check size={14} /> : <Copy size={14} />}
        </button>
      </div>
      <pre>
        <code>{children}</code>
      </pre>
    </div>
  );
}

export function CompareTable({ columns, rows, colors = [], caption }) {
  const [hover, setHover] = useState(null);
  return (
    <div className="table-wrap">
      <table className="compare">
        {caption && <caption>{caption}</caption>}
        <thead>
          <tr>
            {columns.map((c, i) => (
              <th key={c} scope="col" style={colors[i] ? { '--col': colors[i] } : undefined} className={colors[i] ? 'colored' : ''}>
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, ri) => (
            <tr key={ri} className={hover === ri ? 'hover' : ''} onMouseEnter={() => setHover(ri)} onMouseLeave={() => setHover(null)}>
              {r.map((cell, ci) =>
                ci === 0 ? (
                  <th key={ci} scope="row">{cell}</th>
                ) : (
                  <td key={ci}>{cell}</td>
                )
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Click a myth to reveal the reality. Decide first, then reveal. */
export function MythList({ items }) {
  const [open, setOpen] = useState({});
  return (
    <div className="myths">
      {items.map((m, i) => (
        <button key={i} className={`myth ${open[i] ? 'open' : ''}`} onClick={() => setOpen((o) => ({ ...o, [i]: !o[i] }))} aria-expanded={!!open[i]}>
          <span className="myth-q">
            <span className="myth-tag">Myth</span>
            {m.myth}
          </span>
          <AnimatePresence initial={false}>
            {open[i] ? (
              <motion.span className="myth-a" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}>
                <span className="myth-tag real">Reality</span>
                {m.truth}
              </motion.span>
            ) : (
              <span className="myth-hint">Think first, then click to reveal</span>
            )}
          </AnimatePresence>
        </button>
      ))}
    </div>
  );
}

/** Plain list of "where you'll meet this in real life". */
export function KeyPoints({ items }) {
  return (
    <ul className="keypoints">
      {items.map((it, i) => (
        <li key={i}>{it}</li>
      ))}
    </ul>
  );
}

export function Panel({ title, controls, children, className = '', footer }) {
  return (
    <div className={`panel ${className}`}>
      {(title || controls) && (
        <div className="panel-head">
          {title && <h3>{title}</h3>}
          {controls && <div className="panel-controls">{controls}</div>}
        </div>
      )}
      <div className="panel-body">{children}</div>
      {footer && <div className="panel-foot">{footer}</div>}
    </div>
  );
}
