import { useState } from 'react';
import { Play, Pause, RotateCcw, Zap, Clock } from 'lucide-react';
import { useInterval } from '../lib/hooks.js';

/*
  TCP congestion control (classic Reno-style) as a live chart.
  cwnd = how many packets TCP allows "in flight" before waiting for ACKs.
  Slow start doubles cwnd every round trip, congestion avoidance adds 1.
  On loss: 3 duplicate ACKs → halve; timeout → back to 1.
*/
const W = 1000;
const H = 300;
const PAD = { l: 52, r: 16, t: 18, b: 34 };
const SHOW = 40;
const YMAX = 70;

function initial() {
  return { t: 0, cwnd: 1, ssthresh: 32, pts: [{ t: 0, cwnd: 1, phase: 'ss' }], events: [], note: 'Slow start: cwnd doubles every round trip.' };
}

export default function CongestionChart() {
  const [s, setS] = useState(initial);
  const [running, setRunning] = useState(false);
  const [capacity, setCapacity] = useState(44);
  const [pending, setPending] = useState(null);

  useInterval(() => {
    setS((st) => {
      let { cwnd, ssthresh } = st;
      let phase;
      let ev = null;
      let note = st.note;
      const trigger = pending || (cwnd > capacity ? 'auto' : null);
      if (trigger === 'timeout') {
        ssthresh = Math.max(2, Math.floor(cwnd / 2));
        cwnd = 1;
        phase = 'ss';
        ev = { type: 'timeout', label: 'timeout' };
        note = `Timeout: something is badly wrong. ssthresh = ${ssthresh}, cwnd falls to 1, slow start again.`;
      } else if (trigger) {
        ssthresh = Math.max(2, Math.floor(cwnd / 2));
        cwnd = ssthresh;
        phase = 'ca';
        ev = { type: 'loss', label: trigger === 'auto' ? 'router full' : '3 dup ACKs' };
        note = `${trigger === 'auto' ? 'The network’s capacity was exceeded, a router dropped a packet and' : ''} 3 duplicate ACKs arrived: halve the window (cwnd = ssthresh = ${ssthresh}) and keep going.`;
      } else if (cwnd < ssthresh) {
        cwnd = Math.min(cwnd * 2, ssthresh);
        phase = 'ss';
        note = `Slow start: cwnd doubles each round trip (now ${cwnd}) until it reaches ssthresh (${ssthresh}).`;
      } else {
        cwnd += 1;
        phase = 'ca';
        note = `Congestion avoidance: carefully +1 per round trip (now ${cwnd}), probing for spare capacity.`;
      }
      const t = st.t + 1;
      const pts = [...st.pts, { t, cwnd, phase }].slice(-SHOW - 1);
      const events = ev ? [...st.events, { t, ...ev }].filter((e) => e.t > t - SHOW) : st.events.filter((e) => e.t > t - SHOW);
      return { t, cwnd, ssthresh, pts, events, note };
    });
    setPending(null);
  }, 520, running);

  const t0 = Math.max(0, s.t - SHOW);
  const x = (t) => PAD.l + ((t - t0) / SHOW) * (W - PAD.l - PAD.r);
  const y = (v) => H - PAD.b - (Math.min(v, YMAX) / YMAX) * (H - PAD.t - PAD.b);

  return (
    <div className="cc">
      <div className="row" style={{ marginBottom: '0.7rem' }}>
        <button className="btn primary" onClick={() => setRunning((r) => !r)}>
          {running ? <Pause size={16} /> : <Play size={16} />} {running ? 'Pause' : s.t ? 'Resume' : 'Start sending'}
        </button>
        <button className="btn" onClick={() => setPending('loss')} disabled={!running}>
          <Zap size={16} /> Drop a packet
        </button>
        <button className="btn" onClick={() => setPending('timeout')} disabled={!running}>
          <Clock size={16} /> Cause a timeout
        </button>
        <button className="icon-btn" onClick={() => { setS(initial()); setRunning(false); }} aria-label="Reset chart">
          <RotateCcw size={16} />
        </button>
        <span className="spacer" />
        <label className="slider-field">
          Network capacity
          <input type="range" min={16} max={64} step={2} value={capacity} onChange={(e) => setCapacity(Number(e.target.value))} />
          <b>{capacity}</b>
        </label>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="cc-svg" role="img" aria-label="Congestion window over time">
        {[0, 10, 20, 30, 40, 50, 60, 70].map((v) => (
          <g key={v}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(v)} y2={y(v)} stroke="var(--line)" strokeWidth={1} />
            <text x={PAD.l - 8} y={y(v) + 4} textAnchor="end" className="svg-mono svg-muted" fontSize={11}>{v}</text>
          </g>
        ))}
        <text x={14} y={H / 2} transform={`rotate(-90 14 ${H / 2})`} textAnchor="middle" className="svg-text svg-muted" fontSize={12}>cwnd (packets in flight)</text>
        <text x={W - PAD.r} y={H - 8} textAnchor="end" className="svg-text svg-muted" fontSize={12}>time (round trips) →</text>
        <line x1={PAD.l} x2={W - PAD.r} y1={y(capacity)} y2={y(capacity)} stroke="var(--bad)" strokeWidth={1.5} strokeDasharray="8 5" />
        <text x={W - PAD.r - 4} y={y(capacity) - 6} textAnchor="end" fontSize={12} fill="var(--bad)" className="svg-text">network capacity: above this, routers drop packets</text>
        <line x1={PAD.l} x2={W - PAD.r} y1={y(s.ssthresh)} y2={y(s.ssthresh)} stroke="var(--warn)" strokeWidth={1.5} strokeDasharray="3 4" />
        <text x={PAD.l + 6} y={y(s.ssthresh) - 6} fontSize={12} fill="var(--warn)" className="svg-mono">ssthresh {s.ssthresh}</text>
        {s.pts.slice(1).map((p, i) => {
          const a = s.pts[i];
          return <line key={p.t} x1={x(a.t)} y1={y(a.cwnd)} x2={x(p.t)} y2={y(p.cwnd)} stroke={p.phase === 'ss' ? 'var(--tcp)' : 'var(--dns)'} strokeWidth={3.2} strokeLinecap="round" />;
        })}
        {s.pts.map((p) => (
          <circle key={`c${p.t}`} cx={x(p.t)} cy={y(p.cwnd)} r={3} fill={p.phase === 'ss' ? 'var(--tcp)' : 'var(--dns)'} />
        ))}
        {s.events.map((e) => (
          <g key={`e${e.t}`}>
            <line x1={x(e.t)} x2={x(e.t)} y1={PAD.t} y2={H - PAD.b} stroke={e.type === 'timeout' ? 'var(--bad)' : 'var(--warn)'} strokeWidth={1} strokeDasharray="2 3" />
            <text x={x(e.t) + 4} y={PAD.t + 12} fontSize={11} className="svg-mono" fill={e.type === 'timeout' ? 'var(--bad)' : 'var(--warn)'}>{e.label}</text>
          </g>
        ))}
      </svg>
      <div className="cc-legend small">
        <span><i style={{ background: 'var(--tcp)' }} /> slow start (×2 per round trip)</span>
        <span><i style={{ background: 'var(--dns)' }} /> congestion avoidance (+1 per round trip)</span>
        <span className="mono">cwnd = {s.cwnd}</span>
      </div>
      <p className="cc-note">{s.note}</p>
    </div>
  );
}
