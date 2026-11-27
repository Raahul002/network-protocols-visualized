import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Play, Pause, RotateCcw, ChevronLeft, ChevronRight, Lock } from 'lucide-react';
import { usePrefersReducedMotion } from '../lib/hooks.js';

/*
  A "ladder diagram" player — the classic way network engineers draw protocols.
  Lanes are the machines (columns). Each step is one message (an arrow) or one
  local action (a note). Time flows downwards.

  step = {
    from, to,            lane ids (from === to → a local action note)
    label,               short text on the arrow (keep it short)
    title, text,         narration shown in the side panel
    fields: [[k, v]],    what is inside the packet
    lost, encrypted,     visual modifiers
    color,               CSS color for the arrow
    states: {laneId: 'ESTABLISHED'}  lane status after this step
    tag                  small topic chip, e.g. 'TCP'
  }
*/

const TOP = 26;
const ROW = 52;
const DROP = 18;
const CH = 7.9; // approx. width of one monospace char at font-size 13 (viewBox units)

function laneStatesUpTo(lanes, steps, cur) {
  const st = Object.fromEntries(lanes.map((l) => [l.id, { text: l.state || '', color: null }]));
  for (let i = 0; i <= cur && i < steps.length; i++) {
    for (const [k, v] of Object.entries(steps[i].states || {})) st[k] = { text: v, color: steps[i].color || null };
  }
  return st;
}

function Arrowhead({ x1, y1, x2, y2, color }) {
  const a = Math.atan2(y2 - y1, x2 - x1);
  const s = 9;
  const p1 = [x2 - s * Math.cos(a - 0.45), y2 - s * Math.sin(a - 0.45)];
  const p2 = [x2 - s * Math.cos(a + 0.45), y2 - s * Math.sin(a + 0.45)];
  return <polygon points={`${x2},${y2} ${p1[0]},${p1[1]} ${p2[0]},${p2[1]}`} fill={color} />;
}

function Row({ step, i, laneX, lanes, isCurrent, speed, reduced, onPick, accent, VBW }) {
  const y = TOP + i * ROW + 14;
  const color = step.color || accent;
  const dur = reduced ? 0 : 0.85 / speed;
  const bandClick = (
    <rect x={0} y={y - 22} width={VBW} height={ROW} fill={isCurrent ? 'var(--accent-soft)' : 'transparent'} className="seq-band" onClick={() => onPick(i)} />
  );

  if (step.from === step.to) {
    const x = laneX[step.from];
    const w = step.label.length * CH + 26;
    const isRightmost = lanes[lanes.length - 1].id === step.from;
    const bx = isRightmost ? x - w - 10 : x + 10;
    return (
      <g>
        {bandClick}
        <motion.g initial={isCurrent && !reduced ? { opacity: 0 } : false} animate={{ opacity: 1 }} transition={{ duration: dur * 0.6 }} onClick={() => onPick(i)} className="seq-click">
          <rect x={bx} y={y - 12} width={w} height={26} rx={5} fill="var(--paper-2)" stroke={color} strokeDasharray="4 3" strokeWidth={1.5} />
          <circle cx={x} cy={y + 1} r={4} fill={color} />
          <text x={bx + w / 2} y={y + 5.5} textAnchor="middle" className="seq-note" fill={color}>
            {step.label}
          </text>
        </motion.g>
      </g>
    );
  }

  const x1 = laneX[step.from];
  const xEnd = laneX[step.to];
  const frac = step.lost ? 0.58 : 1;
  const x2 = x1 + (xEnd - x1) * frac;
  const y1 = y;
  const y2 = y + DROP * frac;
  const midX = (x1 + x2) / 2;
  const labelW = step.label.length * CH + (step.encrypted ? 20 : 0) + 12;
  const pillW = labelW + 6;

  const line = (
    <>
      {step.encrypted && <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={color} strokeWidth={9} strokeOpacity={0.16} strokeLinecap="round" />}
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={color} strokeWidth={2} strokeDasharray={step.dashed ? '6 4' : undefined} />
      {!step.lost && <Arrowhead x1={x1} y1={y1} x2={x2} y2={y2} color={color} />}
    </>
  );

  const label = (
    <g>
      <rect x={midX - labelW / 2} y={y1 - 21} width={labelW} height={17} rx={3} fill="var(--paper-2)" opacity={0.92} />
      {step.encrypted && <Lock x={midX - labelW / 2 + 4} y={y1 - 19.5} width={13} height={13} color={color} strokeWidth={2.4} />}
      <text x={midX + (step.encrypted ? 9 : 0)} y={y1 - 8} textAnchor="middle" className="seq-label" fill={color}>
        {step.label}
      </text>
    </g>
  );

  const lostMark = step.lost && (
    <g transform={`translate(${x2},${y2})`}>
      <motion.g initial={isCurrent && !reduced ? { scale: 0, opacity: 0 } : false} animate={{ scale: 1, opacity: 1 }} transition={{ delay: isCurrent ? dur : 0, duration: 0.25 }}>
        <circle cx={0} cy={0} r={11} fill="var(--bad)" />
        <path d="M-5,-5 L5,5 M5,-5 L-5,5" stroke="#fff" strokeWidth={2.4} />
      </motion.g>
    </g>
  );

  if (!isCurrent || reduced) {
    return (
      <g className="seq-click" onClick={() => onPick(i)}>
        {bandClick}
        {line}
        {label}
        {lostMark}
      </g>
    );
  }

  return (
    <g className="seq-click" onClick={() => onPick(i)}>
      {bandClick}
      <motion.g initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: dur * 0.85, duration: 0.25 }}>
        {line}
        {label}
      </motion.g>
      <motion.line x1={x1} y1={y1} x2={x2} y2={y2} stroke={color} strokeWidth={2} strokeOpacity={0.35} initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: dur, ease: 'easeInOut' }} />
      <motion.g initial={{ x: x1, y: y1, opacity: 1 }} animate={{ x: x2, y: y2, opacity: [1, 1, 0] }} transition={{ duration: dur * 1.15, ease: 'easeInOut', opacity: { times: [0, 0.8, 1], duration: dur * 1.15 } }}>
        <rect x={-pillW / 2} y={-12} width={pillW} height={24} rx={12} fill={color} />
        <text x={0} y={4.5} textAnchor="middle" className="seq-pill">
          {step.label}
        </text>
      </motion.g>
      {lostMark}
    </g>
  );
}

export default function SequencePlayer({ lanes, scenarios, steps, intro, outro, title, accent = 'var(--accent)', autoPlay = false, height, wide }) {
  const scs = scenarios || [{ id: 'main', name: title, steps, intro, outro }];
  const [si, setSi] = useState(0);
  const sc = scs[si];
  const n = sc.steps.length;
  const [cur, setCur] = useState(-1);
  const reduced = usePrefersReducedMotion();
  const [playing, setPlaying] = useState(autoPlay && !reduced);
  const [speed, setSpeed] = useState(1);
  const boxRef = useRef(null);
  const innerRef = useRef(null);
  // Draw at real pixel size (1 SVG unit = 1 CSS px) so text never shrinks.
  const [VBW, setVBW] = useState(680);
  useEffect(() => {
    const el = innerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(([e]) => setVBW(Math.max(560, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const margin = VBW * (lanes.length >= 5 ? 0.075 : lanes.length === 4 ? 0.1 : 0.14);
  const laneX = useMemo(
    () => Object.fromEntries(lanes.map((l, i) => [l.id, lanes.length === 1 ? VBW / 2 : margin + (i * (VBW - 2 * margin)) / (lanes.length - 1)])),
    [lanes, margin, VBW]
  );

  useEffect(() => {
    if (!playing) return undefined;
    if (cur >= n - 1) {
      setPlaying(false);
      return undefined;
    }
    const t = setTimeout(() => setCur((c) => c + 1), (cur < 0 ? 300 : 2700) / speed);
    return () => clearTimeout(t);
  }, [playing, cur, n, speed]);

  const switchScenario = (i) => {
    setSi(i);
    setCur(-1);
    setPlaying(false);
  };
  const next = () => setCur((c) => Math.min(n - 1, c + 1));
  const prev = () => setCur((c) => Math.max(-1, c - 1));
  const restart = () => {
    setCur(-1);
    setPlaying(false);
  };
  const toggle = () => {
    if (cur >= n - 1) {
      setCur(-1);
      setPlaying(true);
    } else setPlaying((p) => !p);
  };
  const pick = (i) => {
    setPlaying(false);
    setCur(i);
  };

  const onKey = (e) => {
    if (e.target.closest('button, select, input')) return;
    if (e.key === 'ArrowRight') { e.preventDefault(); setPlaying(false); next(); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); setPlaying(false); prev(); }
    else if (e.key === ' ') { e.preventDefault(); toggle(); }
    else if (e.key.toLowerCase() === 'r') restart();
  };

  const states = laneStatesUpTo(lanes, sc.steps, cur);
  const svgH = TOP + n * ROW + 18;
  const step = cur >= 0 ? sc.steps[cur] : null;
  const brackets = (sc.brackets || []).filter((b) => cur >= b.to);

  return (
    <div className="seq" ref={boxRef} tabIndex={0} onKeyDown={onKey} style={{ '--accent': accent }} aria-label={`${sc.name || title || 'Flow diagram'}. Use left and right arrow keys to step.`}>
      {scs.length > 1 && (
        <div className="seq-tabs" role="tablist">
          {scs.map((s, i) => (
            <button key={s.id} role="tab" aria-selected={i === si} className={i === si ? 'on' : ''} onClick={() => switchScenario(i)}>
              {s.name}
            </button>
          ))}
        </div>
      )}

      <div className={`seq-grid ${wide ? 'wide' : ''}`}>
        <div className="seq-diagram">
          <div className="seq-scroll">
            <div className="seq-inner" ref={innerRef}>
              <div className="seq-lanes">
                {lanes.map((l) => {
                  const Icon = l.icon;
                  return (
                    <div key={l.id} className="seq-lane" style={{ left: `${(laneX[l.id] / VBW) * 100}%` }}>
                      <span className="seq-lane-icon">{Icon ? <Icon size={18} /> : null}</span>
                      <span className="seq-lane-label">{l.label}</span>
                      {l.sub && <span className="seq-lane-sub">{l.sub}</span>}
                      <span className={`seq-state ${states[l.id].text ? '' : 'empty'}`} style={states[l.id].color ? { background: states[l.id].color } : undefined}>{states[l.id].text || '·'}</span>
                    </div>
                  );
                })}
              </div>
              <svg viewBox={`0 0 ${VBW} ${svgH}`} className="seq-svg" style={height ? { maxHeight: height } : undefined} role="img" aria-label="Message flow">
                {lanes.map((l) => (
                  <line key={l.id} x1={laneX[l.id]} y1={0} x2={laneX[l.id]} y2={svgH} stroke="var(--line-strong)" strokeWidth={1.5} strokeDasharray="2 5" />
                ))}
                {brackets.map((b, k) => {
                  const y1 = TOP + b.from * ROW - 6;
                  const y2 = TOP + b.to * ROW + 38;
                  return (
                    <g key={k} className="seq-bracket">
                      <path d={`M18,${y1} L10,${y1} L10,${y2} L18,${y2}`} fill="none" stroke="var(--ink-2)" strokeWidth={1.5} />
                      <text x={6} y={(y1 + y2) / 2} transform={`rotate(-90 6 ${(y1 + y2) / 2})`} textAnchor="middle" className="seq-bracket-text">
                        {b.label}
                      </text>
                    </g>
                  );
                })}
                {sc.steps.slice(0, cur + 1).map((s, i) => (
                  <Row key={`${si}-${i}`} step={s} i={i} laneX={laneX} lanes={lanes} isCurrent={i === cur} speed={speed} reduced={reduced} onPick={pick} accent={accent} VBW={VBW} />
                ))}
                {cur < 0 && (
                  <text x={VBW / 2} y={TOP + 40} textAnchor="middle" className="seq-empty">
                    Press Play, or click here and use the → key
                  </text>
                )}
              </svg>
            </div>
          </div>

          <div className="seq-controls">
            <button className="icon-btn" onClick={restart} aria-label="Restart" title="Restart (R)">
              <RotateCcw size={17} />
            </button>
            <button className="icon-btn" onClick={() => { setPlaying(false); prev(); }} aria-label="Previous step" disabled={cur < 0} title="Previous (←)">
              <ChevronLeft size={19} />
            </button>
            <button className="btn primary play" onClick={toggle} aria-label={playing ? 'Pause' : 'Play'}>
              {playing ? <Pause size={17} /> : <Play size={17} />}
              {playing ? 'Pause' : cur >= n - 1 ? 'Replay' : 'Play'}
            </button>
            <button className="icon-btn" onClick={() => { setPlaying(false); next(); }} aria-label="Next step" disabled={cur >= n - 1} title="Next (→)">
              <ChevronRight size={19} />
            </button>
            <div className="seq-progress" aria-hidden="true">
              {sc.steps.map((_, i) => (
                <button key={i} tabIndex={-1} className={i <= cur ? 'done' : ''} onClick={() => pick(i)} />
              ))}
            </div>
            <label className="speed">
              Speed
              <select value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
                <option value={0.5}>0.5×</option>
                <option value={1}>1×</option>
                <option value={1.5}>1.5×</option>
                <option value={2}>2×</option>
              </select>
            </label>
          </div>
        </div>

        <div className="seq-narration" aria-live="polite">
          <div className="seq-narr-inner">
          {step ? (
            <>
              <div className="seq-stepno">
                Step {cur + 1} of {n}
                {step.tag && <span className="chip small" style={{ '--chip': step.color || accent }}>{step.tag}</span>}
                {step.lost && <span className="chip small" style={{ '--chip': 'var(--bad)' }}>lost</span>}
                {step.encrypted && <span className="chip small" style={{ '--chip': 'var(--tls)' }}>encrypted</span>}
              </div>
              <h4>{step.title || step.label}</h4>
              <div className="seq-text">{step.text}</div>
              {step.fields && (
                <table className="fields">
                  <tbody>
                    {step.fields.map(([k, v]) => (
                      <tr key={k}>
                        <th>{k}</th>
                        <td>{v}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              {cur === n - 1 && sc.outro && <div className="seq-outro">{sc.outro}</div>}
            </>
          ) : (
            <>
              <div className="seq-stepno">{sc.name || title}</div>
              <div className="seq-text">{sc.intro || 'Step through the conversation one message at a time.'}</div>
              <p className="seq-keys">Keyboard: → next step, ← back, Space to play or pause, R to restart. You can also click any arrow in the diagram.</p>
            </>
          )}
          </div>
        </div>
      </div>
    </div>
  );
}
