import { useState } from 'react';
import { RotateCcw } from 'lucide-react';

/* Pick the right tool for each real-life situation.  item = { text, answer, why } */
export default function ScenarioGame({ items, options, title }) {
  const [i, setI] = useState(0);
  const [pick, setPick] = useState(null);
  const [score, setScore] = useState(0);
  const done = i >= items.length;
  const it = items[i];

  if (done) {
    return (
      <div className="scenario">
        <p className="scenario-q">
          You got <strong>{score} of {items.length}</strong> right.
        </p>
        <button className="btn" onClick={() => { setI(0); setPick(null); setScore(0); }}>
          <RotateCcw size={16} /> Play again
        </button>
      </div>
    );
  }
  const right = pick != null && pick === it.answer;
  return (
    <div className="scenario">
      <div className="scenario-top">
        <span>{title}</span>
        <span>{i + 1} / {items.length}</span>
      </div>
      <p className="scenario-q">{it.text}</p>
      <div className="row">
        {options.map((o) => (
          <button
            key={o.value}
            className={`btn scenario-opt ${pick == null ? '' : o.value === it.answer ? 'right' : o.value === pick ? 'wrong' : 'dim'}`}
            style={{ '--so': o.color }}
            onClick={() => {
              if (pick != null) return;
              setPick(o.value);
              if (o.value === it.answer) setScore((s) => s + 1);
            }}
          >
            {o.label}
          </button>
        ))}
      </div>
      {pick != null && (
        <div className={`scenario-why ${right ? 'right' : 'wrong'}`}>
          <strong>{right ? 'Yes.' : `It’s ${options.find((o) => o.value === it.answer).label}.`}</strong> {it.why}
          <div>
            <button className="btn primary small" onClick={() => { setI(i + 1); setPick(null); }}>
              {i + 1 >= items.length ? 'See score' : 'Next situation'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
