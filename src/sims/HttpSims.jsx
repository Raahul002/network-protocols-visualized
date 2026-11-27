import { useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Play, Pause, RotateCcw, Smartphone, Wifi, RadioTower } from 'lucide-react';
import { useInterval, useRafLoop, useForceRender } from '../lib/hooks.js';
import { Segmented } from '../components/ui.jsx';

/* =================================================================== */
/* Page-load race: HTTP/1.1 vs HTTP/2 vs HTTP/3                         */
/* =================================================================== */
/*
  Simplified but faithful model (1 tick = 25 simulated ms, RTT = 8 ticks = 200 ms):
  - The link delivers 1 chunk per tick, shared by everything (same bandwidth for all three).
  - HTTP/1.1: TCP+TLS setup (2 RTT) per connection, max 6 connections, ONE request at a time per
    connection, and each new request waits 1 RTT for its first byte.
  - HTTP/2: one TCP+TLS connection, all requests at once, responses interleaved (multiplexed).
  - HTTP/3: one QUIC connection (1 RTT setup, TLS built in), multiplexed like HTTP/2.
  - A lost chunk is resent after ~1 RTT. Until then, data that arrives behind it is held back:
      HTTP/1.1 → only that connection waits, HTTP/2 → EVERY stream waits (TCP head-of-line blocking),
      HTTP/3 → only that one stream waits.
*/
const RTT = 8;
const MS = 25;
const RES = [
  { name: 'index.html', size: 4, color: '#14213d' },
  { name: 'style.css', size: 3, color: '#2b59e0' },
  { name: 'app.js', size: 5, color: '#d9650f' },
  { name: 'vendor.js', size: 6, color: '#7a3fb0' },
  { name: 'logo.svg', size: 2, color: '#13845f' },
  { name: 'hero.jpg', size: 7, color: '#cf2c43' },
  { name: 'font.woff2', size: 3, color: '#0a8593' },
  { name: 'photo-1.jpg', size: 4, color: '#b77b00' },
  { name: 'photo-2.jpg', size: 4, color: '#8a5a44' },
  { name: 'analytics.js', size: 2, color: '#5d6b8a' },
];
const PROTOS = {
  h1: { name: 'HTTP/1.1', stack: 'over TLS + TCP', setup: 2, maxConn: 6, scope: 'conn', color: 'var(--ink-2)', setupLabel: 'TCP + TLS' },
  h2: { name: 'HTTP/2', stack: 'over TLS + TCP', setup: 2, maxConn: 1, scope: 'conn', color: 'var(--tcp)', setupLabel: 'TCP + TLS' },
  h3: { name: 'HTTP/3', stack: 'over QUIC (UDP)', setup: 1, maxConn: 1, scope: 'stream', color: 'var(--http)', setupLabel: 'QUIC (incl. TLS)' },
};
const LOSS = { none: [], one: [14], three: [11, 21, 30] };

function makeState(key, lossKey) {
  const P = PROTOS[key];
  return {
    key, P, t: 0, delivered: 0, rr: -1, htmlRequested: false, htmlDone: false, finished: null,
    loss: new Set(LOSS[lossKey]),
    conns: [{ id: 0, readyAt: P.setup * RTT, cur: null, blockedUntil: -1, setupFrom: 0, wire: [] }],
    extraSetup: null,
    queue: [],
    res: RES.map(() => ({ done: 0, buf: 0, lost: 0, discoveredAt: null, requestedAt: null, firstByteAt: null, endAt: null, conn: 0, blockedUntil: -1, segs: [] })),
    events: [],
  };
}

const remaining = (r, i) => RES[i].size - r.done - r.buf - r.lost;

function blocked(s, i) {
  const r = s.res[i];
  if (s.P.scope === 'stream') return r.blockedUntil > s.t;
  return s.conns[r.conn].blockedUntil > s.t;
}

function request(s, i, connId) {
  const r = s.res[i];
  r.requestedAt = s.t;
  r.firstByteAt = s.t + RTT;
  r.conn = connId;
}

function release(s) {
  const t = s.t;
  const releaseRes = (r) => {
    r.done += r.buf + r.lost;
    r.buf = 0;
    r.lost = 0;
  };
  if (s.P.scope === 'stream') {
    s.res.forEach((r) => {
      if (r.blockedUntil !== -1 && r.blockedUntil <= t) {
        releaseRes(r);
        r.blockedUntil = -1;
      }
    });
  } else {
    s.conns.forEach((c) => {
      if (c.blockedUntil !== -1 && c.blockedUntil <= t) {
        s.res.forEach((r) => r.conn === c.id && releaseRes(r));
        c.blockedUntil = -1;
      }
    });
  }
}

function checkDone(s) {
  s.res.forEach((r, i) => {
    if (r.requestedAt == null || r.endAt != null || r.done < RES[i].size) return;
    r.endAt = s.t;
    if (s.P.maxConn > 1) s.conns[r.conn].cur = null;
    if (i === 0) {
      s.htmlDone = true;
      // The browser parses the HTML and discovers 9 more files.
      if (s.P.maxConn > 1) {
        for (let k = 1; k < RES.length; k++) {
          s.queue.push(k);
          s.res[k].discoveredAt = s.t;
        }
        for (let c = 1; c < s.P.maxConn; c++) s.conns.push({ id: c, readyAt: s.t + s.P.setup * RTT, cur: null, blockedUntil: -1, setupFrom: s.t, wire: [] });
        s.extraSetup = { from: s.t, to: s.t + s.P.setup * RTT };
      } else {
        for (let k = 1; k < RES.length; k++) {
          s.res[k].discoveredAt = s.t;
          request(s, k, 0);
        }
      }
    }
  });
}

function tick(s) {
  if (s.finished != null) return;
  const t = s.t;
  release(s);
  checkDone(s);

  // idle, ready connections pick work (HTTP/1.1: one request at a time per connection)
  s.conns.forEach((c) => {
    if (t < c.readyAt) return;
    if (!s.htmlRequested) {
      if (c.id === 0) {
        request(s, 0, 0);
        c.cur = 0;
        s.htmlRequested = true;
      }
      return;
    }
    if (s.P.maxConn > 1 && c.cur == null && s.queue.length) {
      const k = s.queue.shift();
      request(s, k, c.id);
      c.cur = k;
    }
  });

  // deliver one chunk (shared bandwidth), round-robin across eligible streams
  const eligible = s.res.map((r, i) => i).filter((i) => {
    const r = s.res[i];
    return r.requestedAt != null && t >= r.firstByteAt && remaining(r, i) > 0;
  });
  const pushed = new Set();
  if (eligible.length) {
    const next = eligible.find((i) => i > s.rr) ?? eligible[0];
    s.rr = next;
    const r = s.res[next];
    s.delivered += 1;
    const conn = s.conns[r.conn];
    if (s.loss.has(s.delivered)) {
      r.lost += 1;
      if (s.P.scope === 'stream') r.blockedUntil = Math.max(r.blockedUntil, t + RTT);
      else conn.blockedUntil = Math.max(conn.blockedUntil, t + RTT);
      s.events.push({ t, i: next });
      conn.wire.push({ c: RES[next].color, lost: true });
    } else {
      if (blocked(s, next)) r.buf += 1;
      else r.done += 1;
      conn.wire.push({ c: RES[next].color, held: blocked(s, next) });
    }
    pushed.add(conn.id);
  }
  s.conns.forEach((c) => {
    if (!pushed.has(c.id)) c.wire.push(null);
    if (c.wire.length > 22) c.wire.shift();
  });

  checkDone(s);

  // record waterfall segments for this tick
  s.res.forEach((r, i) => {
    if (r.endAt != null && r.endAt <= t) return;
    let type = null;
    if (r.requestedAt == null) type = r.discoveredAt != null ? 'queued' : null;
    else if (t < r.firstByteAt) type = 'wait';
    else if (blocked(s, i) || r.buf > 0 || r.lost > 0) type = 'blocked';
    else type = 'recv';
    if (!type) return;
    const last = r.segs[r.segs.length - 1];
    if (last && last.type === type && last.to === t) last.to = t + 1;
    else r.segs.push({ from: t, to: t + 1, type });
  });

  if (s.res.every((r) => r.endAt != null)) s.finished = Math.max(...s.res.map((r) => r.endAt));
  s.t += 1;
}

function Waterfall({ s, scale }) {
  const pct = (v) => `${(v / scale) * 100}%`;
  const P = s.P;
  return (
    <div className="wf">
      <div className="wf-row setup">
        <span className="wf-name">{P.setupLabel}</span>
        <div className="wf-track">
          <div className="wf-seg setup" style={{ left: 0, width: pct(Math.min(s.t, P.setup * RTT)) }} />
          {s.extraSetup && <div className="wf-seg setup" style={{ left: pct(s.extraSetup.from), width: pct(Math.max(0, Math.min(s.t, s.extraSetup.to) - s.extraSetup.from)) }} title="5 more connections" />}
        </div>
      </div>
      {RES.map((r, i) => (
        <div className="wf-row" key={r.name}>
          <span className="wf-name">
            <i style={{ background: r.color }} />
            {r.name}
          </span>
          <div className="wf-track">
            {s.res[i].segs.map((g, k) => (
              <div key={k} className={`wf-seg ${g.type}`} style={{ left: pct(g.from), width: pct(g.to - g.from), '--rc': r.color }} />
            ))}
            {s.res[i].endAt != null && <span className="wf-done" style={{ left: pct(s.res[i].endAt) }} />}
          </div>
        </div>
      ))}
      <div className="wf-cursor" style={{ left: `calc(var(--wf-label) + (100% - var(--wf-label)) * ${Math.min(1, s.t / scale)})` }} />
    </div>
  );
}

function Wire({ s }) {
  const conns = s.conns;
  return (
    <div className="wire" aria-label="Chunks on the wire">
      {(s.P.maxConn > 1 ? Array.from({ length: 6 }, (_, k) => conns[k]) : [conns[0]]).map((c, k) => (
        <div className={`wire-row ${s.P.maxConn > 1 ? 'thin' : ''}`} key={k}>
          {s.P.maxConn > 1 && <span className="wire-label">conn {k + 1}</span>}
          <div className="wire-cells">
            {Array.from({ length: 22 }, (_, j) => {
              const w = c ? c.wire[c.wire.length - 22 + j] : null;
              return <span key={j} className={`wire-cell ${w?.lost ? 'lost' : ''} ${w?.held ? 'held' : ''}`} style={w && !w.lost ? { background: w.c } : undefined} />;
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

export function MultiplexSim() {
  const [lossKey, setLossKey] = useState('none');
  const [speed, setSpeed] = useState(1);
  const sims = useRef(null);
  if (!sims.current) sims.current = Object.keys(PROTOS).map((k) => makeState(k, 'none'));
  const [running, setRunning] = useState(false);
  const render = useForceRender();

  useInterval(() => {
    sims.current.forEach(tick);
    if (sims.current.every((s) => s.finished != null)) setRunning(false);
    render();
  }, 75 / speed, running);

  const reset = (lk = lossKey) => {
    sims.current = Object.keys(PROTOS).map((k) => makeState(k, lk));
    setRunning(false);
    render();
  };
  const play = () => {
    if (sims.current.every((s) => s.finished != null)) reset();
    setRunning((r) => !r);
  };
  const maxFinish = Math.max(0, ...sims.current.map((s) => s.finished ?? s.t));
  const scale = Math.max(104, maxFinish + 4);

  return (
    <div className="mux">
      <div className="mux-controls">
        <button className="btn primary" onClick={play}>
          {running ? <Pause size={16} /> : <Play size={16} />} {running ? 'Pause' : sims.current[0].t ? 'Resume' : 'Load the page'}
        </button>
        <button className="icon-btn" onClick={() => reset()} aria-label="Reset">
          <RotateCcw size={16} />
        </button>
        <Segmented options={[{ value: 'none', label: 'No packet loss' }, { value: 'one', label: '1 lost packet' }, { value: 'three', label: '3 lost packets' }]} value={lossKey} onChange={(v) => { setLossKey(v); reset(v); }} label="Packet loss" size="sm" />
        <Segmented options={[{ value: 0.5, label: '0.5×' }, { value: 1, label: '1×' }, { value: 2, label: '2×' }]} value={speed} onChange={setSpeed} label="Speed" size="sm" />
        <span className="small muted">RTT 200 ms, same bandwidth for all three</span>
      </div>
      <div className="mux-cols">
        {sims.current.map((s) => (
          <div className="mux-col" key={s.key} style={{ '--pc': s.P.color }}>
            <div className="mux-head">
              <div>
                <strong>{s.P.name}</strong>
                <span className="small muted"> {s.P.stack}</span>
              </div>
              <span className={`mux-time ${s.finished != null ? 'done' : ''}`}>{((s.finished ?? s.t) * MS / 1000).toFixed(2)} s</span>
            </div>
            <div className="small muted mux-sub">{s.P.maxConn > 1 ? '6 connections, one file at a time each' : 'one connection, all files at once'}</div>
            <Wire s={s} />
            <Waterfall s={s} scale={scale} />
            {s.events.length > 0 && (
              <p className="mux-event small">
                {s.P.scope === 'stream'
                  ? `Packet lost on ${RES[s.events[s.events.length - 1].i].name}: only that stream waits; the others keep going.`
                  : s.P.maxConn > 1
                    ? `Packet lost: only the connection carrying ${RES[s.events[s.events.length - 1].i].name} stalls.`
                    : 'Packet lost: TCP holds back EVERY stream until it is resent (head-of-line blocking).'}
              </p>
            )}
          </div>
        ))}
      </div>
      <div className="wf-legend small">
        <span><i className="wf-seg queued" /> queued (no free connection)</span>
        <span><i className="wf-seg wait" /> request sent, waiting for first byte</span>
        <span><i className="wf-seg recv" style={{ '--rc': '#2b59e0' }} /> downloading</span>
        <span><i className="wf-seg blocked" /> stuck behind a lost packet</span>
        <span><i className="wf-seg setup" /> connection setup</span>
      </div>
    </div>
  );
}

/* =================================================================== */
/* Round trips before the first byte                                     */
/* =================================================================== */
const RTT_PRESETS = [
  { ms: 10, label: 'Same city (~10 ms)' },
  { ms: 60, label: 'India → Singapore (~60 ms)' },
  { ms: 130, label: 'India → Europe (~130 ms)' },
  { ms: 230, label: 'India → US East (~230 ms)' },
];
const SETUPS = [
  { name: 'HTTP/1.1 or HTTP/2 over TCP + TLS 1.2', segs: [['TCP', 1, 'var(--tcp)'], ['TLS 1.2', 2, 'var(--tls)'], ['request → response', 1, 'var(--http)']] },
  { name: 'HTTP/2 over TCP + TLS 1.3', segs: [['TCP', 1, 'var(--tcp)'], ['TLS 1.3', 1, 'var(--tls)'], ['request → response', 1, 'var(--http)']] },
  { name: 'HTTP/3 over QUIC (first visit)', segs: [['QUIC + TLS 1.3', 1, 'var(--udp)'], ['request → response', 1, 'var(--http)']] },
  { name: 'HTTP/3 over QUIC, 0-RTT (return visit)', segs: [['request rides with the handshake', 1, 'var(--http)']] },
];

export function RttCompare() {
  const [rtt, setRtt] = useState(130);
  const max = 4 * rtt;
  return (
    <div className="rttc">
      <div className="row" style={{ marginBottom: '0.9rem' }}>
        <span className="small muted">Distance to the server:</span>
        <Segmented options={RTT_PRESETS.map((p) => ({ value: p.ms, label: p.label }))} value={rtt} onChange={setRtt} label="Round-trip time" size="sm" />
      </div>
      {SETUPS.map((s) => {
        const total = s.segs.reduce((a, g) => a + g[1], 0);
        return (
          <div className="rttc-row" key={s.name}>
            <div className="rttc-name">
              <span>{s.name}</span>
              <b className="mono">{total * rtt} ms</b>
            </div>
            <div className="rttc-bar">
              {s.segs.map(([label, n, c], k) => (
                <motion.div key={label + k} className="rttc-seg" style={{ background: c }} initial={false} animate={{ width: `${((n * rtt) / max) * 100}%` }} transition={{ duration: 0.45 }}>
                  <span>{label}{n > 1 ? ` ×${n}` : ''}</span>
                </motion.div>
              ))}
            </div>
          </div>
        );
      })}
      <p className="small muted" style={{ marginBottom: 0 }}>Time until the first byte of the page arrives, on a brand-new connection (DNS not included). Latencies are approximate.</p>
    </div>
  );
}

/* =================================================================== */
/* HPACK header compression                                             */
/* =================================================================== */
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/142.0';
const REQS = [
  [
    [':method', 'GET', 'static', 2, 1],
    [':scheme', 'https', 'static', 7, 1],
    [':path', '/index.html', 'static', 5, 1],
    [':authority', 'shop.example', 'literal+index', 1, 11],
    ['user-agent', UA, 'literal+index', 58, 44],
    ['accept-encoding', 'gzip, deflate, br, zstd', 'literal+index', 16, 19],
    ['cookie', 'session=8f2a91c0d4e7', 'literal+index', 32, 17],
  ],
  [
    [':method', 'GET', 'static', 2, 1],
    [':scheme', 'https', 'static', 7, 1],
    [':path', '/style.css', 'literal', 4, 9],
    [':authority', 'shop.example', 'dynamic', 65, 1],
    ['user-agent', UA, 'dynamic', 64, 1],
    ['accept-encoding', 'gzip, deflate, br, zstd', 'dynamic', 63, 1],
    ['cookie', 'session=8f2a91c0d4e7', 'dynamic', 62, 1],
  ],
];
const KIND = {
  static: (n) => `static table #${n}: whole header is one number`,
  dynamic: (n) => `dynamic table #${n}: sent before, now 1 byte`,
  literal: (n) => `name = static #${n}, value spelled out (Huffman-coded)`,
  'literal+index': (n) => `name = static #${n}, value spelled out, then SAVED to the dynamic table`,
};

export function HpackDemo() {
  const [r, setR] = useState(0);
  const rows = REQS[r];
  const plain = rows.reduce((a, [n, v]) => a + n.replace(/^:/, '').length + v.length + 4, 0) + 16;
  const packed = rows.reduce((a, x) => a + x[4], 0);
  return (
    <div className="hpack">
      <div className="row" style={{ marginBottom: '0.8rem' }}>
        <Segmented options={[{ value: 0, label: 'Request 1: index.html' }, { value: 1, label: 'Request 2: style.css' }]} value={r} onChange={setR} label="Request" size="sm" />
        <span className="spacer" />
        <span className="badge">HTTP/1.1 text ≈ {plain} bytes</span>
        <span className="badge" style={{ background: 'var(--http)', color: '#fff' }}>HPACK ≈ {packed} bytes</span>
      </div>
      <div className="hpack-rows">
        <AnimatePresence mode="popLayout">
          {rows.map(([n, v, kind, idx, bytes], k) => (
            <motion.div key={`${r}-${k}`} className={`hpack-row ${kind}`} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: k * 0.06 }}>
              <span className="mono hpack-h">
                <b>{n}</b> {v.length > 34 ? `${v.slice(0, 34)}…` : v}
              </span>
              <span className="hpack-kind">{KIND[kind](idx)}</span>
              <span className="mono hpack-b">{bytes} B</span>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
      <p className="small" style={{ marginBottom: 0 }}>
        {r === 0
          ? 'First request: common headers come from a built-in table of 61 entries (static table). New values are spelled out once and remembered by both sides.'
          : 'Second request on the same connection: almost every header is now a single byte pointing into the dynamic table. Cookies and user-agent strings are no longer re-sent in full every time.'}
      </p>
    </div>
  );
}

/* =================================================================== */
/* QUIC connection migration                                            */
/* =================================================================== */
export function ConnectionMigration() {
  const [t, setT] = useState(0);
  const [running, setRunning] = useState(false);
  const st = useRef(null);
  if (!st.current) st.current = { tcp: 0, quic: 0, tcpState: 'downloading', tcpLog: [], quicLog: [] };
  const SWITCH = 2.6;

  useRafLoop((dt) => {
    const s = st.current;
    const nt = t + dt;
    const rate = 14; // % per second
    // QUIC: brief path validation, then continues on the same connection ID
    if (nt < SWITCH || nt > SWITCH + 0.35) s.quic = Math.min(100, s.quic + rate * dt);
    if (t < SWITCH && nt >= SWITCH) {
      s.quicLog.push('Network changed. Same connection ID 0x7a3f… so the server recognises us');
      s.quicLog.push('PATH_CHALLENGE / PATH_RESPONSE on the new path (one quick round trip)');
      s.tcpLog.push('IP address changed. The old TCP connection (old IP + port) is dead');
    }
    if (t < SWITCH + 0.35 && nt >= SWITCH + 0.35) s.quicLog.push('Download continues without a new handshake');
    // TCP: stalls until the app notices, then reconnects (TCP + TLS) and resumes
    if (nt < SWITCH) s.tcp = Math.min(100, s.tcp + rate * dt);
    else if (nt < SWITCH + 1.8) s.tcpState = 'stalled';
    else if (nt < SWITCH + 2.6) {
      if (s.tcpState !== 'reconnecting') s.tcpLog.push('Timeout noticed → new TCP handshake + TLS handshake');
      s.tcpState = 'reconnecting';
    } else {
      if (s.tcpState !== 'downloading') s.tcpLog.push('Reconnected, resuming the download (Range request)');
      s.tcpState = 'downloading';
      s.tcp = Math.min(100, s.tcp + rate * dt);
    }
    setT(nt);
    if (s.tcp >= 100 && s.quic >= 100) setRunning(false);
  }, running);

  const reset = () => {
    st.current = { tcp: 0, quic: 0, tcpState: 'downloading', tcpLog: [], quicLog: [] };
    setT(0);
    setRunning(false);
  };
  const s = st.current;
  const onCell = t >= SWITCH;
  const phoneX = Math.min(88, 8 + (t / (SWITCH + 0.6)) * 70);

  return (
    <div className="migr">
      <div className="row" style={{ marginBottom: '0.8rem' }}>
        <button className="btn primary" onClick={() => (t > 0 && s.tcp >= 100 ? (reset(), setTimeout(() => setRunning(true), 30)) : setRunning((r) => !r))}>
          {running ? <Pause size={16} /> : <Play size={16} />} {running ? 'Pause' : t > 0 && s.tcp < 100 ? 'Resume' : 'Walk out of the café'}
        </button>
        <button className="icon-btn" onClick={reset} aria-label="Reset">
          <RotateCcw size={16} />
        </button>
        <span className="small muted">Your phone is downloading a file and leaves Wi-Fi for mobile data.</span>
      </div>
      <div className="migr-scene">
        <div className="zone wifi"><Wifi size={18} /> Café Wi-Fi <span className="mono small">IP 192.168.1.23</span></div>
        <div className="zone cell"><RadioTower size={18} /> Mobile data (4G/5G) <span className="mono small">IP 100.72.14.9</span></div>
        <div className="phone" style={{ left: `${phoneX}%` }}>
          <Smartphone size={30} />
          <span className="mono small">{onCell ? '100.72.14.9' : '192.168.1.23'}</span>
        </div>
      </div>
      <div className="migr-rows">
        {[
          { k: 'tcp', name: 'HTTP/2 over TCP', color: 'var(--tcp)', pct: s.tcp, state: s.tcpState, log: s.tcpLog, id: 'identified by: IP + port pairs' },
          { k: 'quic', name: 'HTTP/3 over QUIC', color: 'var(--http)', pct: s.quic, state: onCell && t < SWITCH + 0.35 ? 'validating path' : 'downloading', log: s.quicLog, id: 'identified by: connection ID 0x7a3f…' },
        ].map((row) => (
          <div className="migr-row" key={row.k} style={{ '--mc': row.color }}>
            <div className="migr-name">
              <strong>{row.name}</strong>
              <span className="small muted">{row.id}</span>
            </div>
            <div className="migr-bar">
              <div style={{ width: `${row.pct}%` }} className={row.state !== 'downloading' && row.pct < 100 ? 'paused' : ''} />
              <span className="mono small">{row.pct >= 100 ? 'done' : `${Math.floor(row.pct)}% ${row.state !== 'downloading' ? `(${row.state})` : ''}`}</span>
            </div>
            <div className="log small" style={{ minHeight: '3.2rem' }}>
              {row.log.length === 0 ? <div className="muted">…</div> : row.log.slice(-3).map((l, i) => <div key={i}>{l}</div>)}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* =================================================================== */
/* Anatomy of an HTTP/1.1 message                                       */
/* =================================================================== */
const MSG = {
  req: [
    [['GET', 'Method: what to do. GET reads, POST creates/submits, PUT replaces, PATCH edits, DELETE removes.'], [' '], ['/products?id=42', 'Path and query string: which resource on this server.'], [' '], ['HTTP/1.1', 'Protocol version. In HTTP/2 and HTTP/3 this line becomes pseudo-headers (:method, :path, :scheme, :authority).']],
    [['Host: shop.example', 'Which website. Required in HTTP/1.1 because one IP can host many sites. Becomes :authority in HTTP/2/3.']],
    [['User-Agent: Mozilla/5.0 …', 'Which browser/app is asking. Long, and sent with every request; header compression saves a lot here.']],
    [['Accept: text/html', 'Content negotiation: which formats the client prefers.']],
    [['Cookie: session=8f2a91c0d4e7', 'State: HTTP itself is stateless, so login sessions ride along in cookies on every request.']],
    [['', 'A blank line (CRLF CRLF) ends the headers. HTTP/1.1 is text, so parsers look for this to know where headers stop.']],
  ],
  res: [
    [['HTTP/1.1', 'Version.'], [' '], ['200 OK', 'Status code: 2xx success, 3xx redirect (301, 304 Not Modified), 4xx client error (404, 403), 5xx server error (500, 503).']],
    [['Content-Type: text/html; charset=utf-8', 'What the body is, so the browser knows how to handle it.']],
    [['Content-Length: 5120', 'Body size in bytes, so the client knows where this response ends on a reused (keep-alive) connection.']],
    [['Cache-Control: max-age=300', 'How long the browser may reuse this response without asking again.']],
    [['Alt-Svc: h3=":443"; ma=86400', 'Advertises HTTP/3: “I also speak HTTP/3 on UDP port 443, remember that for a day.” The browser tries QUIC next time.']],
    [['', 'Blank line, then the body.']],
    [['<!doctype html><html>…', 'The body: the actual HTML (or JSON, image bytes…).']],
  ],
};

export function HttpAnatomy() {
  const [sel, setSel] = useState(['req', 0, 0]);
  const desc = useMemo(() => {
    const [m, l, k] = sel;
    return MSG[m][l][k][1];
  }, [sel]);
  const render = (m) =>
    MSG[m].map((line, l) => (
      <div key={l} className="anat-line">
        {line.map(([text, d], k) =>
          d ? (
            <button key={k} className={`anat-tok ${sel[0] === m && sel[1] === l && sel[2] === k ? 'on' : ''} ${text === '' ? 'blank' : ''}`} onClick={() => setSel([m, l, k])}>
              {text === '' ? '↵ (empty line)' : text}
            </button>
          ) : (
            <span key={k}>{text}</span>
          )
        )}
      </div>
    ));
  return (
    <div className="anat">
      <div className="two-col">
        <div>
          <h4>Request (browser → server)</h4>
          <div className="anat-msg mono">{render('req')}</div>
        </div>
        <div>
          <h4>Response (server → browser)</h4>
          <div className="anat-msg mono">{render('res')}</div>
        </div>
      </div>
      <p className="anat-desc">{desc}</p>
    </div>
  );
}
