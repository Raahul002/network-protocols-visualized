import { useEffect, useRef, useState } from 'react';
import { Play, RotateCcw } from 'lucide-react';

/*
  A pretend terminal that "runs" a command and prints sample output line by line.
  The output is illustrative (realistic format, example values) — you can run
  the same command on their own machine to see live results.
*/
export default function Terminal({ command, output, note }) {
  const [shown, setShown] = useState(0);
  const [running, setRunning] = useState(false);
  const lines = output.split('\n');
  const timer = useRef(null);

  useEffect(() => () => clearInterval(timer.current), []);

  const run = () => {
    clearInterval(timer.current);
    setShown(0);
    setRunning(true);
    let k = 0;
    timer.current = setInterval(() => {
      k += 1;
      setShown(k);
      if (k >= lines.length) {
        clearInterval(timer.current);
        setRunning(false);
      }
    }, 70);
  };

  return (
    <div className="term">
      <div className="term-bar">
        <span className="term-dots" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
        <span className="term-title">Terminal (sample output)</span>
        <button className="term-run" onClick={run} disabled={running}>
          {shown > 0 ? <RotateCcw size={14} /> : <Play size={14} />} {shown > 0 ? 'Run again' : 'Run'}
        </button>
      </div>
      <pre className="term-body">
        <span className="term-prompt">$ </span>
        <span className="term-cmd">{command}</span>
        {'\n'}
        {lines.slice(0, shown).join('\n')}
        {running && <span className="term-cursor">▍</span>}
      </pre>
      {note && <p className="term-note">{note}</p>}
    </div>
  );
}
