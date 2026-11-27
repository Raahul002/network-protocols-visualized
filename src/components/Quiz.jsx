import { useState } from 'react';
import { CheckCircle2, XCircle, RotateCcw } from 'lucide-react';

/* q = { q, options: [], answer: index, why } */
export default function Quiz({ questions, title = 'Check yourself', accent = 'var(--accent)' }) {
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState(null);
  const [score, setScore] = useState(0);
  const [done, setDone] = useState(false);
  const q = questions[i];

  const choose = (k) => {
    if (picked != null) return;
    setPicked(k);
    if (k === q.answer) setScore((s) => s + 1);
  };
  const next = () => {
    if (i + 1 >= questions.length) setDone(true);
    else {
      setI(i + 1);
      setPicked(null);
    }
  };
  const reset = () => {
    setI(0);
    setPicked(null);
    setScore(0);
    setDone(false);
  };

  if (done) {
    const pct = Math.round((score / questions.length) * 100);
    return (
      <div className="quiz" style={{ '--accent': accent }}>
        <div className="quiz-result">
          <div className="quiz-score">
            {score}/{questions.length}
          </div>
          <p>{pct === 100 ? 'Perfect. You could teach this.' : pct >= 70 ? 'Strong. Re-read the explanations for the ones you missed.' : 'Go back through the animations once more, then try again.'}</p>
          <button className="btn" onClick={reset}>
            <RotateCcw size={16} /> Try again
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="quiz" style={{ '--accent': accent }}>
      <div className="quiz-top">
        <span>{title}</span>
        <span>
          Question {i + 1} of {questions.length}
        </span>
      </div>
      <p className="quiz-q">{q.q}</p>
      <div className="quiz-options">
        {q.options.map((o, k) => {
          const state = picked == null ? '' : k === q.answer ? 'right' : k === picked ? 'wrong' : 'dim';
          return (
            <button key={k} className={`quiz-opt ${state}`} onClick={() => choose(k)} disabled={picked != null}>
              <span className="quiz-letter">{String.fromCharCode(65 + k)}</span>
              <span>{o}</span>
              {state === 'right' && <CheckCircle2 size={18} className="quiz-mark" />}
              {state === 'wrong' && <XCircle size={18} className="quiz-mark" />}
            </button>
          );
        })}
      </div>
      {picked != null && (
        <div className={`quiz-why ${picked === q.answer ? 'right' : 'wrong'}`}>
          <strong>{picked === q.answer ? 'Correct.' : 'Not quite.'}</strong> {q.why}
          <div>
            <button className="btn primary" onClick={next}>
              {i + 1 >= questions.length ? 'See score' : 'Next question'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
