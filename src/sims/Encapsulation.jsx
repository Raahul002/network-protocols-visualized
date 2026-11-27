import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronLeft, ChevronRight, Play } from 'lucide-react';

const LAYERS = [
  { name: 'HTTP', color: 'var(--http)', head: 'GET /index.html  Host: shop.example', bytes: 78, what: 'Your browser writes the actual request: which page, which site, which formats it accepts. This is the “letter”.' },
  { name: 'TLS record', color: 'var(--tls)', head: 'type 23 · v1.2 · len', tail: 'auth tag', bytes: 22, what: 'TLS encrypts the HTTP text (now it looks like random bytes) and adds a 5-byte record header plus a 16-byte authentication tag that detects tampering.' },
  { name: 'TCP segment', color: 'var(--tcp)', head: 'port 52144 → 443 · seq 1001', bytes: 20, what: 'TCP adds ports (which program) and a sequence number so the receiver can put bytes back in order and acknowledge them.' },
  { name: 'IP packet', color: 'var(--ip)', head: '192.168.1.5 → 203.0.113.10 · TTL 64', bytes: 20, what: 'IP adds source and destination addresses. Routers only look at this layer to decide where to forward the packet next.' },
  { name: 'Wi-Fi / Ethernet frame', color: 'var(--ink-2)', head: 'MAC a4:83… → router MAC', tail: 'FCS', bytes: 18, what: 'The link layer adds hardware (MAC) addresses for just the next hop, plus a checksum (FCS). This outer wrapper is replaced at every router.' },
];

const CIPHER = '9f 3a c1 07 5e d2 88 41 b6 0c 7f e9 …';

export default function Encapsulation() {
  const [level, setLevel] = useState(1);
  const [auto, setAuto] = useState(false);

  useEffect(() => {
    if (!auto) return undefined;
    if (level >= LAYERS.length) {
      setAuto(false);
      return undefined;
    }
    const t = setTimeout(() => setLevel((l) => l + 1), 1300);
    return () => clearTimeout(t);
  }, [auto, level]);

  const total = LAYERS.slice(0, level).reduce((s, l) => s + l.bytes, 0);
  const top = LAYERS[level - 1];

  // Build nested boxes from the inside out.
  let inner = (
    <motion.div layout className="encap-data" key="data">
      {level >= 2 ? <span className="mono">{CIPHER}</span> : <span className="mono">{LAYERS[0].head}</span>}
      <span className="encap-tagline">{level >= 2 ? 'encrypted HTTP (unreadable)' : 'HTTP request (plain text)'}</span>
    </motion.div>
  );
  for (let i = 1; i < level; i++) {
    const L = LAYERS[i];
    inner = (
      <motion.div layout key={L.name} className="encap-box" style={{ '--ec': L.color }} initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.35 }}>
        <div className="encap-hdr">
          <strong>{L.name} header</strong>
          <span className="mono">{L.head}</span>
        </div>
        {inner}
        {L.tail && (
          <div className="encap-tail">
            <span className="mono">{L.tail}</span>
          </div>
        )}
      </motion.div>
    );
  }

  return (
    <div className="encap">
      <div className="encap-stage">{inner}</div>
      <div className="encap-info">
        <div className="row">
          <button className="icon-btn" onClick={() => setLevel((l) => Math.max(1, l - 1))} disabled={level <= 1} aria-label="Remove a layer">
            <ChevronLeft size={18} />
          </button>
          <button className="btn primary" onClick={() => (level >= LAYERS.length ? setLevel(1) : setLevel(level + 1))}>
            {level >= LAYERS.length ? 'Start again' : `Wrap in ${LAYERS[level].name}`}
            {level < LAYERS.length && <ChevronRight size={16} />}
          </button>
          <button className="btn" onClick={() => { setLevel(1); setAuto(true); }}>
            <Play size={15} /> Play all
          </button>
          <span className="spacer" />
          <span className="badge">{total} bytes so far</span>
        </div>
        <AnimatePresence mode="wait">
          <motion.p key={level} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="encap-what">
            <strong style={{ color: top.color }}>{top.name}:</strong> {top.what}
          </motion.p>
        </AnimatePresence>
        {level === LAYERS.length && (
          <p className="small muted">
            The receiver unwraps in reverse order: the network card strips the frame, the OS strips IP and TCP, TLS decrypts, and finally the web server reads plain HTTP.
            About {Math.round(((total - 78) / total) * 100)}% of this small packet is headers, which is why protocols fight to keep headers small.
          </p>
        )}
      </div>
    </div>
  );
}
