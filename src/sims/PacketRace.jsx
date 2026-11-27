import { useRef, useState } from 'react';
import { Send, RotateCcw, Pause, Play } from 'lucide-react';
import { useRafLoop, useForceRender, mulberry32 } from '../lib/hooks.js';
import { Segmented } from '../components/ui.jsx';

/*
  TCP vs UDP over the same lossy network.
  - Each packet's FIRST trip has the same luck (lost or not, how slow) for both protocols, so it's a fair race.
  - TCP: sliding window of 4, cumulative ACKs ("send me #n next"), receiver buffers out-of-order packets,
    fast retransmit after 3 duplicate ACKs, retransmission timeout as a fallback.
  - UDP: sends everything once. Whatever arrives, arrives, in whatever order.
*/
const P = { gap: 0.36, travel: 1.15, jitter: 0.75, ackTravel: 1.05, W: 4, rto: 4.2 };
const SX = 150; // sender x
const RX = 850; // receiver x
const vis = (ch) => (ch === ' ' ? '␣' : ch);

function makeSim(msg, lossPct, seed) {
  const rand = mulberry32(seed);
  const N = msg.length;
  const first = Array.from({ length: N }, () => ({ lost: rand() < lossPct / 100, jitter: rand(), lostAt: 0.35 + rand() * 0.3 }));
  return {
    now: 0, N, msg, loss: lossPct / 100, rand: mulberry32(seed * 7 + 13), first, id: 1, packets: [],
    tcp: { base: 0, next: 0, lastSend: -99, timerStart: 0, lastAck: 0, dup: 0, buf: {}, expected: 0, app: '', sent: 0, retx: 0, appDoneAt: null, done: false, log: [] },
    udp: { next: 0, lastSend: -99, order: [], slots: Array(N).fill(null), sent: 0, done: false, doneAt: null, log: [] },
  };
}

function log(sim, lane, text, cls = '') {
  const L = sim[lane].log;
  L.push({ t: sim.now, text, cls });
  if (L.length > 6) L.shift();
}

function spawn(sim, p) {
  sim.packets.push({ id: sim.id++, t0: sim.now, ...p });
}

function retransmit(sim, s, why) {
  const { tcp } = sim;
  tcp.sent++;
  tcp.retx++;
  spawn(sim, { lane: 'tcp', kind: 'data', seq: s, ch: sim.msg[s], dur: P.travel + sim.rand() * P.jitter, lost: sim.rand() < sim.loss, lostAt: 0.35 + sim.rand() * 0.3, retx: true });
  log(sim, 'tcp', why === 'fast' ? `3 duplicate ACKs → fast retransmit #${s + 1}` : `Timer expired → retransmit #${s + 1}`, 'warn');
}

function arrive(sim, p) {
  const { tcp, udp } = sim;
  if (p.lane === 'udp') {
    udp.slots[p.seq] = p.ch;
    udp.order.push(p.seq);
    const late = udp.order.length > 1 && p.seq < udp.order[udp.order.length - 2];
    log(sim, 'udp', `Got #${p.seq + 1} “${vis(p.ch)}”${late ? ' (out of order!)' : ''}`, late ? 'warn' : '');
    return;
  }
  if (p.kind === 'data') {
    const s = p.seq;
    if (s >= tcp.expected && tcp.buf[s] == null) {
      tcp.buf[s] = p.ch;
      if (s > tcp.expected) log(sim, 'tcp', `Got #${s + 1} early, buffered (waiting for #${tcp.expected + 1})`, 'warn');
      while (tcp.buf[tcp.expected] != null) {
        tcp.app += tcp.buf[tcp.expected];
        tcp.expected++;
      }
      if (s <= tcp.expected - 1 && s === tcp.expected - 1) log(sim, 'tcp', `Got #${s + 1}, delivered in order to the app`, 'ok');
      else if (tcp.expected > s) log(sim, 'tcp', `Gap filled: delivered up to #${tcp.expected}`, 'ok');
      if (tcp.expected === sim.N && tcp.appDoneAt == null) tcp.appDoneAt = sim.now;
    } else {
      log(sim, 'tcp', `Duplicate #${s + 1} ignored`);
    }
    spawn(sim, { lane: 'tcp', kind: 'ack', ack: tcp.expected, dur: P.ackTravel, lost: sim.rand() < sim.loss / 2, lostAt: 0.4 + sim.rand() * 0.2 });
    return;
  }
  // ACK arrives at sender
  const a = p.ack;
  if (a > tcp.base) {
    tcp.base = a;
    tcp.lastAck = a;
    tcp.dup = 0;
    tcp.timerStart = sim.now;
    if (a >= sim.N) {
      tcp.done = true;
      log(sim, 'tcp', 'Final ACK received. Every byte confirmed.', 'ok');
    }
  } else if (a === tcp.lastAck && a < sim.N) {
    tcp.dup++;
    log(sim, 'tcp', `Duplicate ACK ${a + 1} (#${tcp.dup}): receiver still missing #${a + 1}`);
    if (tcp.dup === 3) retransmit(sim, tcp.base, 'fast');
  }
}

function step(sim, dt) {
  sim.now += dt;
  const now = sim.now;
  const { tcp, udp } = sim;

  if (udp.next < sim.N && now - udp.lastSend >= P.gap) {
    const s = udp.next++;
    udp.lastSend = now;
    udp.sent++;
    const f = sim.first[s];
    spawn(sim, { lane: 'udp', kind: 'data', seq: s, ch: sim.msg[s], dur: P.travel + f.jitter * P.jitter, lost: f.lost, lostAt: f.lostAt });
  }

  if (!tcp.done && tcp.next < sim.N && tcp.next < tcp.base + P.W && now - tcp.lastSend >= P.gap) {
    const s = tcp.next++;
    if (tcp.base === s) tcp.timerStart = now;
    tcp.lastSend = now;
    tcp.sent++;
    const f = sim.first[s];
    spawn(sim, { lane: 'tcp', kind: 'data', seq: s, ch: sim.msg[s], dur: P.travel + f.jitter * P.jitter, lost: f.lost, lostAt: f.lostAt });
  }

  if (!tcp.done && tcp.base < tcp.next && now - tcp.timerStart > P.rto) {
    retransmit(sim, tcp.base, 'timeout');
    tcp.timerStart = now;
  }

  for (const p of sim.packets) {
    const frac = (now - p.t0) / p.dur;
    if (p.lost && !p.boom && frac >= p.lostAt) {
      p.boom = now;
      if (p.kind === 'ack') log(sim, 'tcp', `ACK ${p.ack + 1} lost in the network`, 'bad');
      else log(sim, p.lane, `#${p.seq + 1} “${vis(p.ch)}” lost in the network`, 'bad');
    }
    if (p.boom) {
      if (now - p.boom > 0.8) p.dead = true;
      continue;
    }
    if (frac >= 1) {
      p.dead = true;
      arrive(sim, p);
    }
  }
  sim.packets = sim.packets.filter((p) => !p.dead);

  if (!udp.done && udp.next >= sim.N && !sim.packets.some((p) => p.lane === 'udp')) {
    udp.done = true;
    udp.doneAt = now;
    const missing = udp.slots.filter((x) => x == null).length;
    log(sim, 'udp', missing ? `Done sending. ${missing} packet(s) never arrived, and UDP won’t resend.` : 'Done. Lucky: nothing was lost this time.', missing ? 'bad' : 'ok');
  }
}

const Cloud = () => (
  <g aria-hidden="true">
    <path d="M318,138 C270,138 268,82 318,80 C318,40 380,22 425,42 C450,10 540,8 565,40 C605,22 670,40 662,82 C712,86 712,138 662,138 Z" fill="var(--paper-3)" stroke="var(--line-strong)" strokeDasharray="5 5" strokeWidth={1.5} />
    <text x={490} y={157} textAnchor="middle" className="svg-text svg-muted" fontSize={13}>
      the internet: routers, cables, Wi-Fi
    </text>
  </g>
);

function Lane({ sim, lane, color }) {
  const isTcp = lane === 'tcp';
  const L = sim[lane];
  const now = sim.now;
  const packets = sim.packets.filter((p) => p.lane === lane);
  return (
    <svg viewBox="0 0 1000 166" className="race-svg" role="img" aria-label={`${lane.toUpperCase()} packets in flight`}>
      <Cloud />
      <line x1={SX} y1={70} x2={RX} y2={70} stroke="var(--line)" strokeWidth={1.5} />
      {isTcp && <line x1={SX} y1={118} x2={RX} y2={118} stroke="var(--line)" strokeWidth={1.5} strokeDasharray="3 4" />}
      <text x={RX - 4} y={60} textAnchor="end" className="svg-text svg-muted" fontSize={12}>data →</text>
      {isTcp && <text x={SX + 4} y={146} className="svg-text svg-muted" fontSize={12}>← acknowledgements</text>}
      <g>
        <rect x={20} y={40} width={SX - 30} height={90} rx={9} fill="var(--paper-2)" stroke={color} strokeWidth={2} />
        <text x={(20 + SX - 10) / 2} y={80} textAnchor="middle" className="svg-text" fontWeight={700} fontSize={15}>Sender</text>
        <text x={(20 + SX - 10) / 2} y={100} textAnchor="middle" className="svg-mono svg-muted" fontSize={11}>{isTcp ? `window ${P.W}` : 'no window'}</text>
      </g>
      <g>
        <rect x={RX + 10} y={40} width={1000 - RX - 30} height={90} rx={9} fill="var(--paper-2)" stroke={color} strokeWidth={2} />
        <text x={(RX + 10 + 980) / 2} y={80} textAnchor="middle" className="svg-text" fontWeight={700} fontSize={15}>Receiver</text>
        <text x={(RX + 10 + 980) / 2} y={100} textAnchor="middle" className="svg-mono svg-muted" fontSize={11}>{isTcp ? `next: #${Math.min(L.expected + 1, sim.N)}` : `${L.order.length} arrived`}</text>
      </g>
      {packets.map((p) => {
        const frac = Math.min(1, (p.boom ? p.lostAt : (now - p.t0) / p.dur));
        if (p.kind === 'ack') {
          const x = RX - frac * (RX - SX);
          return (
            <g key={p.id} transform={`translate(${x},118)`} opacity={p.boom ? Math.max(0, 1 - (now - p.boom) / 0.8) : 1}>
              <rect x={-30} y={-11} width={60} height={22} rx={11} fill="var(--paper-2)" stroke={color} strokeWidth={1.5} />
              <text x={0} y={4.5} textAnchor="middle" className="svg-mono" fontSize={11.5} fontWeight={600} fill={color}>ACK {p.ack + 1}</text>
              {p.boom && <Boom />}
            </g>
          );
        }
        const x = SX + frac * (RX - SX);
        const fade = p.boom ? Math.max(0, 1 - (now - p.boom) / 0.8) : 1;
        return (
          <g key={p.id} transform={`translate(${x},70)`} opacity={fade}>
            <rect x={-20} y={-17} width={40} height={34} rx={6} fill={p.retx ? 'var(--paper-2)' : color} stroke={p.retx ? 'var(--warn)' : color} strokeWidth={p.retx ? 3 : 1.5} />
            <text x={0} y={2} textAnchor="middle" className="svg-mono" fontSize={15} fontWeight={700} fill={p.retx ? 'var(--ink)' : '#fff'}>{vis(p.ch)}</text>
            <text x={0} y={13} textAnchor="middle" className="svg-mono" fontSize={9} fill={p.retx ? 'var(--ink-2)' : '#fff'} opacity={0.9}>#{p.seq + 1}</text>
            {p.boom && <Boom />}
          </g>
        );
      })}
    </svg>
  );
}

const Boom = () => (
  <g>
    <circle r={15} fill="var(--bad)" />
    <path d="M-6,-6 L6,6 M6,-6 L-6,6" stroke="#fff" strokeWidth={3} />
  </g>
);

function Strip({ label, cells }) {
  return (
    <div className="strip">
      <span className="strip-label">{label}</span>
      <div className="strip-cells">
        {cells.map((c, i) => (
          <span key={i} className={`cell ${c.cls}`} title={c.title}>
            {c.ch}
          </span>
        ))}
      </div>
    </div>
  );
}

export default function PacketRace() {
  const [msg, setMsg] = useState('HELLO WORLD');
  const [loss, setLoss] = useState(20);
  const [speed, setSpeed] = useState(1);
  const [seed, setSeed] = useState(4);
  const simRef = useRef(makeSim('HELLO WORLD', 20, 4));
  const [running, setRunning] = useState(false);
  const [started, setStarted] = useState(false);
  const render = useForceRender();

  useRafLoop((dt) => {
    const sim = simRef.current;
    step(sim, dt * speed);
    if (sim.tcp.done && sim.udp.done && sim.packets.length === 0) setRunning(false);
    render();
  }, running);

  const start = () => {
    const clean = (msg.toUpperCase().replace(/[^A-Z0-9 !?.]/g, '') || 'HELLO').slice(0, 16);
    setMsg(clean);
    const newSeed = seed + 1;
    setSeed(newSeed);
    simRef.current = makeSim(clean, loss, newSeed);
    setStarted(true);
    setRunning(true);
  };
  const reset = () => {
    simRef.current = makeSim(msg, loss, seed);
    setStarted(false);
    setRunning(false);
  };

  const sim = simRef.current;
  const { tcp, udp } = sim;
  const chars = sim.msg.split('');

  const tcpSender = chars.map((ch, i) => ({
    ch: vis(ch),
    cls: `${i < tcp.base ? 'acked' : i < tcp.next ? 'flight' : 'wait'} ${i >= tcp.base && i < tcp.base + P.W ? 'win' : ''}`,
    title: i < tcp.base ? 'confirmed by ACK' : i < tcp.next ? 'sent, waiting for ACK' : 'not sent yet',
  }));
  const tcpRecv = chars.map((ch, i) => ({
    ch: i < tcp.expected || tcp.buf[i] != null ? vis(ch) : '',
    cls: i < tcp.expected ? 'got' : tcp.buf[i] != null ? 'buf' : 'empty',
    title: i < tcp.expected ? 'delivered to app' : tcp.buf[i] != null ? 'arrived early, held in buffer' : 'missing',
  }));
  const udpSender = chars.map((ch, i) => ({ ch: vis(ch), cls: i < udp.next ? 'sentu' : 'wait', title: i < udp.next ? 'sent (and forgotten)' : 'not sent yet' }));
  const udpRecv = chars.map((ch, i) => ({
    ch: udp.slots[i] != null ? vis(ch) : '',
    cls: udp.slots[i] != null ? 'got' : udp.done ? 'missing' : 'empty',
    title: udp.slots[i] != null ? 'arrived' : udp.done ? 'lost forever' : 'not arrived (yet?)',
  }));
  const udpApp = udp.order.map((s) => sim.msg[s]).join('');
  const fmt = (t) => `${t.toFixed(1)} s`;
  const missing = udp.slots.filter((x) => x == null).length;

  return (
    <div className="race">
      <div className="race-controls">
        <label className="label-field">
          Message (up to 16 letters)
          <input type="text" value={msg} maxLength={16} onChange={(e) => setMsg(e.target.value.toUpperCase())} disabled={running} />
        </label>
        <label className="slider-field">
          Packet loss
          <input type="range" min={0} max={45} step={5} value={loss} onChange={(e) => setLoss(Number(e.target.value))} disabled={running} />
          <b>{loss}%</b>
        </label>
        <Segmented options={[{ value: 0.5, label: '0.5×' }, { value: 1, label: '1×' }, { value: 2, label: '2×' }]} value={speed} onChange={setSpeed} label="Speed" size="sm" />
        <span className="spacer" />
        {started && (
          <button className="icon-btn" onClick={() => setRunning((r) => !r)} aria-label={running ? 'Pause' : 'Resume'}>
            {running ? <Pause size={16} /> : <Play size={16} />}
          </button>
        )}
        <button className="btn primary" onClick={start} disabled={running}>
          <Send size={16} /> {started ? 'Send again' : 'Send message'}
        </button>
        <button className="icon-btn" onClick={reset} aria-label="Reset">
          <RotateCcw size={16} />
        </button>
      </div>

      {[
        { lane: 'tcp', name: 'TCP', color: 'var(--tcp)', desc: 'numbers every packet, waits for acknowledgements, resends what’s missing' },
        { lane: 'udp', name: 'UDP', color: 'var(--udp)', desc: 'sends each packet once and forgets about it' },
      ].map(({ lane, name, color, desc }) => {
        const isTcp = lane === 'tcp';
        const doneAt = isTcp ? tcp.appDoneAt : udp.doneAt;
        return (
          <div className="race-lane" key={lane} style={{ '--lc': color }}>
            <div className="race-head">
              <strong style={{ color }}>{name}</strong>
              <span className="muted small">{desc}</span>
            </div>
            <Lane sim={sim} lane={lane} color={color} />
            <div className="race-bottom">
              <div className="race-strips">
                <Strip label="Sender" cells={isTcp ? tcpSender : udpSender} />
                <Strip label="Receiver" cells={isTcp ? tcpRecv : udpRecv} />
                <div className="app-out">
                  <span className="strip-label">App gets</span>
                  <code className={isTcp ? '' : udp.done && (missing || udpApp !== sim.msg) ? 'bad' : ''}>{(isTcp ? tcp.app : udpApp).replace(/ /g, '␣') || '…'}</code>
                </div>
              </div>
              <div className="race-stats">
                <div className="stat-row">
                  <div className="stat">
                    <b>{sim[lane].sent}</b>
                    <span>packets sent</span>
                  </div>
                  {isTcp && (
                    <div className="stat">
                      <b>{tcp.retx}</b>
                      <span>resent</span>
                    </div>
                  )}
                  <div className="stat">
                    <b>{isTcp ? tcp.expected : sim.N - missing}/{sim.N}</b>
                    <span>{isTcp ? 'delivered in order' : 'arrived'}</span>
                  </div>
                  <div className="stat">
                    <b>{doneAt != null ? fmt(doneAt) : started ? fmt(sim.now) : '—'}</b>
                    <span>{doneAt != null ? 'finished at' : 'elapsed'}</span>
                  </div>
                </div>
                <div className="log" aria-live="off">
                  {sim[lane].log.length === 0 && <div className="muted">Events will appear here.</div>}
                  {sim[lane].log.map((l, i) => (
                    <div key={i} className={l.cls}>
                      {l.t.toFixed(1)}s {l.text}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        );
      })}
      <div className="race-legend small muted">
        <span><i className="cell acked" /> confirmed by ACK</span>
        <span><i className="cell flight win" /> sent, inside TCP’s window (max {P.W} unconfirmed)</span>
        <span><i className="cell buf" /> arrived early, held back</span>
        <span><i className="cell missing" /> lost for good</span>
        <span><i className="retx-key" /> resent copy</span>
      </div>
    </div>
  );
}
