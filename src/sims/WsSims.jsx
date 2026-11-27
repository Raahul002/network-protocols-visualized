import { useEffect, useMemo, useRef, useState } from 'react';
import { Play, Pause, RotateCcw, Shuffle, Send, Unplug, Megaphone } from 'lucide-react';
import { useRafLoop, useForceRender, mulberry32 } from '../lib/hooks.js';
import { sha1Bytes, toBase64, toHex } from '../lib/sha1.js';
import { Segmented } from '../components/ui.jsx';

/* =================================================================== */
/* Polling vs long polling vs SSE vs WebSocket on a live timeline       */
/* =================================================================== */
const L = 0.3; // one-way latency in seconds (slowed down so arrows are visible)
const HORIZON = 120;
const WIN = 14;
const REQ_BYTES = 700; // typical HTTP request headers incl. cookies
const RES_BYTES = 300; // typical HTTP response headers

function genEvents(seed) {
  const r = mulberry32(seed);
  const server = [];
  const client = [];
  let t = 1.2;
  while (t < HORIZON) {
    server.push(t);
    t += 0.9 + r() * 3.6;
  }
  t = 4;
  while (t < HORIZON) {
    client.push(t);
    t += 5 + r() * 7;
  }
  return { server, client };
}

function posts(ev, arrows) {
  ev.client.forEach((c) => {
    arrows.push({ t1: c, t2: c + L, up: true, kind: 'post', oh: REQ_BYTES });
    arrows.push({ t1: c + L, t2: c + 2 * L, up: false, kind: 'empty', oh: RES_BYTES });
  });
}

function build(tech, ev, period) {
  const arrows = [];
  const deliveries = [];
  if (tech === 'poll') {
    let prev = -1;
    for (let t = 0; t < HORIZON; t += period) {
      const arrive = t + L;
      const evs = ev.server.filter((e) => e > prev && e <= arrive);
      prev = arrive;
      arrows.push({ t1: t, t2: arrive, up: true, kind: 'req', oh: REQ_BYTES });
      arrows.push({ t1: arrive, t2: arrive + L, up: false, kind: evs.length ? 'data' : 'empty', oh: RES_BYTES });
      evs.forEach((e) => deliveries.push({ e, at: arrive + L }));
    }
    posts(ev, arrows);
  } else if (tech === 'long') {
    let t = 0;
    let idx = 0;
    while (t < HORIZON && idx < ev.server.length) {
      const arrive = t + L;
      arrows.push({ t1: t, t2: arrive, up: true, kind: 'req', oh: REQ_BYTES });
      const respondAt = Math.max(arrive, ev.server[idx]);
      let n = 0;
      while (idx < ev.server.length && ev.server[idx] <= respondAt) {
        deliveries.push({ e: ev.server[idx], at: respondAt + L });
        idx++;
        n++;
      }
      arrows.push({ t1: respondAt, t2: respondAt + L, up: false, kind: 'data', oh: RES_BYTES, held: respondAt - arrive });
      t = respondAt + L;
    }
    posts(ev, arrows);
  } else if (tech === 'sse') {
    arrows.push({ t1: 0, t2: L, up: true, kind: 'hs', oh: REQ_BYTES });
    arrows.push({ t1: L, t2: 2 * L, up: false, kind: 'hs', oh: RES_BYTES });
    ev.server.forEach((e) => {
      const s = Math.max(e, 2 * L);
      arrows.push({ t1: s, t2: s + L, up: false, kind: 'data', oh: 8 });
      deliveries.push({ e, at: s + L });
    });
    posts(ev, arrows);
  } else {
    arrows.push({ t1: 0, t2: L, up: true, kind: 'hs', oh: REQ_BYTES });
    arrows.push({ t1: L, t2: 2 * L, up: false, kind: 'hs', oh: RES_BYTES });
    ev.server.forEach((e) => {
      const s = Math.max(e, 2 * L);
      arrows.push({ t1: s, t2: s + L, up: false, kind: 'data', oh: 2 });
      deliveries.push({ e, at: s + L });
    });
    ev.client.forEach((c) => arrows.push({ t1: c, t2: c + L, up: true, kind: 'frame', oh: 6 }));
    for (let p = 15; p < HORIZON; p += 15) {
      arrows.push({ t1: p, t2: p + L, up: false, kind: 'ping', oh: 2 });
      arrows.push({ t1: p + L, t2: p + 2 * L, up: true, kind: 'ping', oh: 6 });
    }
  }
  return { arrows, deliveries };
}

const TECHS = [
  { id: 'poll', name: 'Short polling', color: 'var(--ink-2)' },
  { id: 'long', name: 'Long polling', color: 'var(--udp)' },
  { id: 'sse', name: 'Server-Sent Events', color: 'var(--http)' },
  { id: 'ws', name: 'WebSocket', color: 'var(--ws)' },
];

function Track({ data, ev, now, color }) {
  const W = 1000;
  const x = (t) => ((t - (now - WIN)) / WIN) * W;
  const yS = 22;
  const yC = 74;
  const visible = data.arrows.filter((a) => a.t1 <= now && a.t2 >= now - WIN);
  return (
    <svg viewBox={`0 0 ${W} 96`} className="rt-svg" preserveAspectRatio="none" role="img" aria-label="Message timeline">
      <line x1={0} x2={W} y1={yS} y2={yS} stroke="var(--line-strong)" strokeWidth={1.5} />
      <line x1={0} x2={W} y1={yC} y2={yC} stroke="var(--line-strong)" strokeWidth={1.5} />
      {visible.map((a, i) => {
        const f = Math.min(1, (now - a.t1) / (a.t2 - a.t1));
        const x1 = x(a.t1);
        const y1 = a.up ? yC : yS;
        const y2t = a.up ? yS : yC;
        const x2 = x1 + (x(a.t2) - x1) * f;
        const y2 = y1 + (y2t - y1) * f;
        const isData = a.kind === 'data' || a.kind === 'frame';
        const stroke = isData ? color : a.kind === 'ping' ? 'var(--ink-3)' : a.kind === 'hs' ? 'var(--tls)' : 'var(--ink-2)';
        return (
          <g key={i}>
            {a.held > 0.4 && <line x1={x(a.t1 - a.held)} x2={x1} y1={yS + 3} y2={yS + 3} stroke="var(--udp)" strokeWidth={4} strokeOpacity={0.25} />}
            <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={stroke} strokeWidth={isData ? 2.6 : 1.5} strokeDasharray={a.kind === 'empty' ? '4 3' : undefined} />
            {f >= 1 && <circle cx={x2} cy={y2} r={isData ? 3.5 : 2.2} fill={stroke} />}
          </g>
        );
      })}
      {ev.server.filter((e) => e <= now && e >= now - WIN).map((e) => (
        <g key={`e${e}`}>
          <circle cx={x(e)} cy={yS - 10} r={5} fill="var(--warn)" />
        </g>
      ))}
      {data.deliveries.filter((d) => d.at <= now && d.at >= now - WIN).map((d, i) => (
        <rect key={`d${i}`} x={x(d.at) - 4} y={yC + 6} width={8} height={8} rx={2} fill="var(--ok)" />
      ))}
    </svg>
  );
}

export function RealtimeCompare() {
  const [seed, setSeed] = useState(3);
  const [period, setPeriod] = useState(2);
  const [running, setRunning] = useState(false);
  const [speed, setSpeed] = useState(1);
  const nowRef = useRef(0);
  const render = useForceRender();
  const ev = useMemo(() => genEvents(seed), [seed]);
  const datas = useMemo(() => Object.fromEntries(TECHS.map((t) => [t.id, build(t.id, ev, period)])), [ev, period]);

  useRafLoop((dt) => {
    nowRef.current += dt * speed;
    if (nowRef.current > HORIZON - 5) {
      nowRef.current = HORIZON - 5;
      setRunning(false);
    }
    render();
  }, running);

  const now = nowRef.current;
  const reset = () => {
    nowRef.current = 0;
    setRunning(false);
    render();
  };

  return (
    <div className="rt">
      <div className="rt-controls">
        <button className="btn primary" onClick={() => setRunning((r) => !r)}>
          {running ? <Pause size={16} /> : <Play size={16} />} {running ? 'Pause' : now > 0 ? 'Resume' : 'Start the clock'}
        </button>
        <button className="icon-btn" onClick={reset} aria-label="Reset">
          <RotateCcw size={16} />
        </button>
        <button className="btn small" onClick={() => { setSeed((s) => s + 1); reset(); }}>
          <Shuffle size={14} /> New events
        </button>
        <label className="slider-field">
          Poll every
          <select value={period} onChange={(e) => setPeriod(Number(e.target.value))}>
            <option value={1}>1 s</option>
            <option value={2}>2 s</option>
            <option value={4}>4 s</option>
          </select>
        </label>
        <Segmented options={[{ value: 1, label: '1×' }, { value: 2, label: '2×' }, { value: 4, label: '4×' }]} value={speed} onChange={setSpeed} label="Speed" size="sm" />
        <span className="mono small muted">t = {now.toFixed(1)} s</span>
      </div>
      <div className="rt-legend small">
        <span><i style={{ background: 'var(--warn)', borderRadius: '50%' }} /> something happens on the server</span>
        <span><i style={{ background: 'var(--ok)' }} /> the user sees it</span>
        <span><i className="line" style={{ borderTop: '2px solid var(--ink-2)' }} /> HTTP request</span>
        <span><i className="line" style={{ borderTop: '2px dashed var(--ink-2)' }} /> empty response (wasted)</span>
        <span><i className="line" style={{ borderTop: '2px solid var(--tls)' }} /> setup</span>
        <span>top line: server, bottom line: browser</span>
      </div>
      {TECHS.map((t) => {
        const d = datas[t.id];
        const sent = d.arrows.filter((a) => a.t1 <= now);
        const reqs = sent.filter((a) => a.up && (a.kind === 'req' || a.kind === 'post' || a.kind === 'hs')).length;
        const bytes = sent.reduce((s, a) => s + a.oh, 0);
        const del = d.deliveries.filter((x) => x.at <= now);
        const avg = del.length ? del.reduce((s, x) => s + (x.at - x.e), 0) / del.length : null;
        return (
          <div className="rt-row" key={t.id} style={{ '--rc': t.color }}>
            <div className="rt-name">
              <strong>{t.name}</strong>
              <span className="mono small">{reqs} HTTP requests</span>
              <span className="mono small">~{(bytes / 1024).toFixed(1)} KB overhead</span>
              <span className="mono small">delay {avg == null ? '—' : `${(avg * 1000).toFixed(0)} ms`}</span>
            </div>
            <Track data={d} ev={ev} now={Math.max(now, 0.001)} color={t.color} />
          </div>
        );
      })}
    </div>
  );
}

/* =================================================================== */
/* Sec-WebSocket-Accept calculator (real SHA-1)                         */
/* =================================================================== */
const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
export function AcceptCalc() {
  const [key, setKey] = useState('dGhlIHNhbXBsZSBub25jZQ==');
  const digest = useMemo(() => sha1Bytes(key + GUID), [key]);
  const randomKey = () => {
    const b = new Uint8Array(16);
    (window.crypto || {}).getRandomValues ? window.crypto.getRandomValues(b) : b.forEach((_, i) => (b[i] = Math.floor(Math.random() * 256)));
    setKey(toBase64(b));
  };
  return (
    <div className="accept">
      <div className="accept-step">
        <span className="accept-n">1</span>
        <div>
          <label className="label-field">
            Browser sends a random Sec-WebSocket-Key (16 random bytes, base64)
            <div className="row">
              <input type="text" className="mono" value={key} onChange={(e) => setKey(e.target.value.trim())} style={{ flex: 1, minWidth: 220 }} spellCheck={false} />
              <button className="btn small" onClick={randomKey}><Shuffle size={14} /> Random key</button>
            </div>
          </label>
        </div>
      </div>
      <div className="accept-step">
        <span className="accept-n">2</span>
        <div>
          <p>Server glues on a fixed “magic” GUID from the WebSocket standard (RFC 6455):</p>
          <code className="accept-code">{key}<b>{GUID}</b></code>
        </div>
      </div>
      <div className="accept-step">
        <span className="accept-n">3</span>
        <div>
          <p>…takes the SHA-1 hash (20 bytes):</p>
          <code className="accept-code">{toHex(digest).match(/.{2}/g).join(' ')}</code>
        </div>
      </div>
      <div className="accept-step">
        <span className="accept-n">4</span>
        <div>
          <p>…and sends it back base64-encoded:</p>
          <code className="accept-code result">Sec-WebSocket-Accept: {toBase64(digest)}</code>
          <p className="small muted">
            The browser does the same calculation and compares. This isn’t security (anyone can compute it); it proves the server really understood the WebSocket upgrade, and stops a
            confused HTTP server or cache from accidentally “accepting”. With the default key you get the exact example from the RFC.
          </p>
        </div>
      </div>
    </div>
  );
}

/* =================================================================== */
/* Frame builder: see the real bytes                                    */
/* =================================================================== */
const FIELD_INFO = {
  b0: 'Byte 1: FIN bit (1 = last fragment of this message) + 3 reserved bits + 4-bit opcode (0x1 text, 0x2 binary, 0x8 close, 0x9 ping, 0xA pong).',
  b1: 'Byte 2: MASK bit (1 = payload is masked; required from browser to server) + 7-bit payload length (0–125). 126 means “real length is in the next 2 bytes”, 127 means “next 8 bytes”.',
  ext: 'Extended payload length, used when the payload is longer than 125 bytes.',
  key: 'Masking key: 4 random bytes chosen for every frame the browser sends. Each payload byte is XORed with key[i % 4].',
  pay: 'Payload: your data. From the browser it is masked (scrambled with the key) so that badly written proxies and caches can’t be tricked into treating it as an HTTP request.',
};

export function FrameBuilder() {
  const [text, setText] = useState('Hello, class!');
  const [dir, setDir] = useState('c2s');
  const [op, setOp] = useState('text');
  const [maskKey, setMaskKey] = useState([0x37, 0xfa, 0x21, 0x3d]);
  const [hover, setHover] = useState('b0');

  const { cells, payloadLen } = useMemo(() => {
    let payload;
    if (op === 'close') {
      const reason = new TextEncoder().encode(text.slice(0, 60));
      payload = new Uint8Array(2 + reason.length);
      payload[0] = 0x03;
      payload[1] = 0xe8; // 1000 normal closure
      payload.set(reason, 2);
    } else payload = new TextEncoder().encode(op === 'ping' ? text.slice(0, 125) : text);
    const opcode = { text: 0x1, ping: 0x9, close: 0x8 }[op];
    const masked = dir === 'c2s';
    const out = [];
    out.push({ v: 0x80 | opcode, f: 'b0' });
    const n = payload.length;
    if (n <= 125) out.push({ v: (masked ? 0x80 : 0) | n, f: 'b1' });
    else if (n <= 0xffff) {
      out.push({ v: (masked ? 0x80 : 0) | 126, f: 'b1' });
      out.push({ v: (n >> 8) & 0xff, f: 'ext' }, { v: n & 0xff, f: 'ext' });
    } else {
      out.push({ v: (masked ? 0x80 : 0) | 127, f: 'b1' });
      for (let i = 7; i >= 0; i--) out.push({ v: Math.floor(n / 2 ** (8 * i)) & 0xff, f: 'ext' });
    }
    if (masked) maskKey.forEach((k) => out.push({ v: k, f: 'key' }));
    payload.forEach((b, i) => out.push({ v: masked ? b ^ maskKey[i % 4] : b, f: 'pay', orig: b }));
    return { cells: out, payloadLen: n };
  }, [text, dir, op, maskKey]);

  const overhead = cells.length - payloadLen;
  return (
    <div className="fb">
      <div className="row" style={{ marginBottom: '0.8rem' }}>
        <label className="label-field" style={{ flex: '1 1 260px' }}>
          {op === 'close' ? 'Close reason' : 'Message'}
          <input type="text" value={text} onChange={(e) => setText(e.target.value)} maxLength={300} />
        </label>
        <Segmented options={[{ value: 'c2s', label: 'Browser → server (masked)' }, { value: 's2c', label: 'Server → browser' }]} value={dir} onChange={setDir} label="Direction" size="sm" />
        <Segmented options={[{ value: 'text', label: 'text' }, { value: 'ping', label: 'ping' }, { value: 'close', label: 'close' }]} value={op} onChange={setOp} label="Frame type" size="sm" />
        {dir === 'c2s' && (
          <button className="btn small" onClick={() => setMaskKey(Array.from({ length: 4 }, () => Math.floor(Math.random() * 256)))}>
            <Shuffle size={14} /> New mask
          </button>
        )}
      </div>
      <div className="fb-bytes" role="list" aria-label="Frame bytes in hexadecimal">
        {cells.slice(0, 120).map((c, i) => (
          <span key={i} role="listitem" className={`fb-byte ${c.f} ${hover === c.f ? 'hl' : ''}`} onMouseEnter={() => setHover(c.f)} onClick={() => setHover(c.f)} title={c.orig != null ? `'${String.fromCharCode(c.orig)}' (0x${c.orig.toString(16).padStart(2, '0')})` : undefined}>
            {c.v.toString(16).padStart(2, '0')}
          </span>
        ))}
        {cells.length > 120 && <span className="muted small"> … {cells.length - 120} more bytes</span>}
      </div>
      <p className="fb-info"><strong>{{ b0: 'FIN + opcode', b1: 'MASK + length', ext: 'Extended length', key: 'Masking key', pay: 'Payload' }[hover]}:</strong> {FIELD_INFO[hover]}</p>
      <p className="small muted" style={{ marginBottom: 0 }}>
        Total {cells.length} bytes for {payloadLen} bytes of data: only <b>{overhead} bytes</b> of framing. A comparable HTTP request would carry several hundred bytes of headers. Hover or tap
        the bytes; try a message longer than 125 characters to see the extended length appear.
      </p>
    </div>
  );
}

/* =================================================================== */
/* Group chat: broadcast, server push, heartbeats, reconnects          */
/* =================================================================== */
const PEOPLE = [
  { id: 'a', name: 'Aarav', x: 150, y: 70, color: '#2b59e0' },
  { id: 'm', name: 'Meera', x: 150, y: 250, color: '#cf2c43' },
  { id: 's', name: 'Sam', x: 850, y: 160, color: '#d9650f' },
];
const SRV = { x: 500, y: 160 };

export function ChatSim() {
  const sim = useRef(null);
  if (!sim.current) {
    sim.current = {
      t: 0, packets: [], id: 1, nextPing: 4,
      clients: Object.fromEntries(PEOPLE.map((p) => [p.id, { state: 'open', retryAt: null, attempt: 0, msgs: [{ sys: true, text: 'Connected (WebSocket open)' }] }])),
    };
  }
  const [drafts, setDrafts] = useState({ a: '', m: '', s: '' });
  const render = useForceRender();
  const S = sim.current;
  const wrapRef = useRef(null);
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    if (!wrapRef.current || typeof IntersectionObserver === 'undefined') return undefined;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting));
    io.observe(wrapRef.current);
    return () => io.disconnect();
  }, []);

  const spawn = (from, to, kind, payload) => {
    S.packets.push({ id: S.id++, from, to, kind, payload, t0: S.t, dur: kind === 'ping' || kind === 'pong' ? 0.55 : 0.75 });
  };
  const posOf = (id) => (id === 'srv' ? SRV : PEOPLE.find((p) => p.id === id));
  const addMsg = (cid, m) => {
    const c = S.clients[cid];
    c.msgs.push(m);
    if (c.msgs.length > 40) c.msgs.shift();
  };

  useRafLoop((dt) => {
    S.t += dt;
    // heartbeats
    if (S.t >= S.nextPing) {
      S.nextPing = S.t + 6;
      PEOPLE.forEach((p) => S.clients[p.id].state === 'open' && spawn('srv', p.id, 'ping'));
    }
    // reconnection timers
    PEOPLE.forEach((p) => {
      const c = S.clients[p.id];
      if (c.state === 'waiting' && S.t >= c.retryAt) {
        c.state = 'handshake';
        spawn(p.id, 'srv', 'upgrade');
      }
    });
    // move packets
    const arrived = [];
    S.packets = S.packets.filter((pk) => {
      if ((S.t - pk.t0) / pk.dur >= 1) {
        arrived.push(pk);
        return false;
      }
      return true;
    });
    arrived.forEach((pk) => {
      if (pk.to === 'srv') {
        if (pk.kind === 'msg') PEOPLE.forEach((p) => S.clients[p.id].state === 'open' && spawn('srv', p.id, 'msg', pk.payload));
        else if (pk.kind === 'upgrade') spawn('srv', pk.from, 'accept');
      } else {
        const c = S.clients[pk.to];
        if (pk.kind === 'msg' && c.state === 'open') addMsg(pk.to, pk.payload);
        else if (pk.kind === 'ping' && c.state === 'open') spawn(pk.to, 'srv', 'pong');
        else if (pk.kind === 'accept') {
          c.state = 'open';
          c.attempt = 0;
          addMsg(pk.to, { sys: true, text: 'Reconnected. (A real app would now fetch the messages it missed.)' });
        }
      }
    });
    render();
  }, visible);

  const send = (cid) => {
    const text = drafts[cid].trim();
    if (!text || S.clients[cid].state !== 'open') return;
    spawn(cid, 'srv', 'msg', { from: cid, text });
    setDrafts((d) => ({ ...d, [cid]: '' }));
  };
  const announce = () => {
    PEOPLE.forEach((p) => S.clients[p.id].state === 'open' && spawn('srv', p.id, 'msg', { from: 'srv', text: 'Quiz starts in 5 minutes!' }));
  };
  const drop = (cid) => {
    const c = S.clients[cid];
    c.attempt += 1;
    const wait = Math.min(8, 2 ** (c.attempt - 1));
    c.state = 'waiting';
    c.retryAt = S.t + wait + 0.5;
    S.packets = S.packets.filter((p) => p.to !== cid && p.from !== cid);
    addMsg(cid, { sys: true, bad: true, text: `Connection lost (close code 1006). Retrying in ${wait}s…` });
  };

  const label = { msg: 'msg', ping: 'ping', pong: 'pong', upgrade: 'Upgrade', accept: '101' };
  return (
    <div className="chat" ref={wrapRef}>
      <div className="row" style={{ marginBottom: '0.6rem' }}>
        <button className="btn" onClick={announce}>
          <Megaphone size={15} /> Server pushes an announcement
        </button>
        <span className="small muted">Grey dots every few seconds are ping/pong heartbeats keeping the connections alive.</span>
      </div>
      <svg viewBox="0 0 1000 320" className="chat-svg" role="img" aria-label="Chat clients connected to a server">
        {PEOPLE.map((p) => {
          const st = S.clients[p.id].state;
          return <line key={p.id} x1={p.x} y1={p.y} x2={SRV.x} y2={SRV.y} stroke={st === 'open' ? 'var(--ws)' : 'var(--line)'} strokeWidth={st === 'open' ? 3 : 2} strokeDasharray={st === 'open' ? undefined : '6 6'} />;
        })}
        <g>
          <rect x={SRV.x - 70} y={SRV.y - 36} width={140} height={72} rx={12} fill="var(--paper-2)" stroke="var(--ws)" strokeWidth={2.5} />
          <text x={SRV.x} y={SRV.y - 4} textAnchor="middle" className="svg-text" fontWeight={700} fontSize={17}>Chat server</text>
          <text x={SRV.x} y={SRV.y + 18} textAnchor="middle" className="svg-mono svg-muted" fontSize={12}>wss://chat.example</text>
        </g>
        {PEOPLE.map((p) => {
          const st = S.clients[p.id].state;
          return (
            <g key={p.id}>
              <circle cx={p.x} cy={p.y} r={34} fill="var(--paper-2)" stroke={p.color} strokeWidth={3} />
              <text x={p.x} y={p.y + 6} textAnchor="middle" className="svg-text" fontWeight={700} fontSize={16}>{p.name}</text>
              <text x={p.x} y={p.y + 54} textAnchor="middle" className="svg-mono" fontSize={12} fill={st === 'open' ? 'var(--ok)' : 'var(--bad)'}>
                {st === 'open' ? 'OPEN' : st === 'handshake' ? 'CONNECTING' : `retry in ${Math.max(0, Math.ceil(S.clients[p.id].retryAt - S.t))}s`}
              </text>
            </g>
          );
        })}
        {S.packets.map((pk) => {
          const a = posOf(pk.from);
          const b = posOf(pk.to);
          const f = Math.min(1, (S.t - pk.t0) / pk.dur);
          const x = a.x + (b.x - a.x) * f;
          const y = a.y + (b.y - a.y) * f;
          const small = pk.kind === 'ping' || pk.kind === 'pong';
          const col = pk.kind === 'msg' ? (pk.payload.from === 'srv' ? 'var(--ws)' : PEOPLE.find((p) => p.id === pk.payload.from).color) : pk.kind === 'upgrade' || pk.kind === 'accept' ? 'var(--tls)' : 'var(--ink-3)';
          return (
            <g key={pk.id} transform={`translate(${x},${y})`}>
              <circle r={small ? 6 : 11} fill={col} />
              {!small && <text y={-15} textAnchor="middle" className="svg-mono" fontSize={11} fill={col}>{label[pk.kind]}</text>}
            </g>
          );
        })}
      </svg>
      <div className="chat-panels">
        {PEOPLE.map((p) => {
          const c = S.clients[p.id];
          return (
            <div className="chat-panel" key={p.id} style={{ '--pc': p.color }}>
              <div className="chat-head">
                <strong>{p.name}’s browser</strong>
                <button className="btn small danger" onClick={() => drop(p.id)} disabled={c.state !== 'open'} title="Simulate losing the network">
                  <Unplug size={13} /> Drop
                </button>
              </div>
              <div className="chat-msgs">
                {c.msgs.slice(-6).map((m, i) =>
                  m.sys ? (
                    <div key={i} className={`chat-sys ${m.bad ? 'bad' : ''}`}>{m.text}</div>
                  ) : (
                    <div key={i} className={`chat-msg ${m.from === p.id ? 'mine' : ''}`}>
                      <b>{m.from === 'srv' ? 'Server' : PEOPLE.find((x) => x.id === m.from).name}:</b> {m.text}
                    </div>
                  )
                )}
              </div>
              <form className="chat-input" onSubmit={(e) => { e.preventDefault(); send(p.id); }}>
                <input type="text" value={drafts[p.id]} onChange={(e) => setDrafts((d) => ({ ...d, [p.id]: e.target.value }))} placeholder={c.state === 'open' ? 'Type a message' : 'Offline…'} disabled={c.state !== 'open'} maxLength={60} />
                <button className="icon-btn" type="submit" disabled={c.state !== 'open'} aria-label="Send">
                  <Send size={15} />
                </button>
              </form>
            </div>
          );
        })}
      </div>
    </div>
  );
}
