import { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Send, Eye, Lock, Unlock, CheckCircle2, XCircle, ShieldCheck, Laptop, Server, Wifi, ChevronRight, RotateCcw } from 'lucide-react';
import { Segmented } from '../components/ui.jsx';

/* ------------------------------------------------------------------ */
/* Eavesdropper on café Wi-Fi                                         */
/* ------------------------------------------------------------------ */
function fakeCipher(text, seed = 7) {
  let h = seed;
  const out = [];
  for (let i = 0; i < Math.max(24, text.length + 16); i++) {
    const c = text.charCodeAt(i % Math.max(1, text.length)) || 0;
    h = (h * 1103515245 + 12345 + c * (i + 3)) >>> 0;
    out.push(((h >>> 16) & 0xff).toString(16).padStart(2, '0'));
  }
  return out.join(' ');
}

export function EavesdropSim() {
  const [mode, setMode] = useState('http');
  const [tamper, setTamper] = useState(false);
  const [msg, setMsg] = useState('to=ravi&amount=500&pin=4321');
  const [phase, setPhase] = useState('idle'); // idle → eve → server → done
  const secure = mode === 'https';
  const tampered = msg.replace(/amount=\d+/, 'amount=50000').replace(/to=\w+/, 'to=eve');
  const cipher = useMemo(() => fakeCipher(msg), [msg]);
  const cipherT = useMemo(() => fakeCipher(msg, 11).replace(/^(\S+ \S+ \S+)/, '$1 ff'), [msg]);

  useEffect(() => {
    if (phase === 'eve') {
      const t = setTimeout(() => setPhase('server'), 1500);
      return () => clearTimeout(t);
    }
    if (phase === 'server') {
      const t = setTimeout(() => setPhase('done'), 900);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [phase]);

  const send = () => setPhase('eve');
  const pos = { idle: '6%', eve: '46%', server: '86%', done: '86%' }[phase];
  const reached = phase === 'done';

  return (
    <div className="eaves">
      <div className="row" style={{ marginBottom: '0.9rem' }}>
        <Segmented options={[{ value: 'http', label: 'http:// (no TLS)', color: 'var(--bad)' }, { value: 'https', label: 'https:// (TLS)', color: 'var(--tls)' }]} value={mode} onChange={(v) => { setMode(v); setPhase('idle'); }} label="Protocol" />
        <label className="slider-field">
          <input type="checkbox" checked={tamper} onChange={(e) => { setTamper(e.target.checked); setPhase('idle'); }} /> Attacker tries to change the message
        </label>
      </div>
      <div className="row" style={{ marginBottom: '1rem' }}>
        <label className="label-field" style={{ flex: '1 1 300px' }}>
          What you send to your bank
          <input type="text" value={msg} onChange={(e) => { setMsg(e.target.value); setPhase('idle'); }} className="mono" />
        </label>
        <button className="btn primary" onClick={send} disabled={phase === 'eve' || phase === 'server'}>
          <Send size={15} /> Send
        </button>
      </div>

      <div className="eaves-track">
        <div className="eaves-node"><Laptop size={22} /><strong>You</strong><span className="small muted">café Wi-Fi</span></div>
        <div className="eaves-node eve"><Wifi size={22} /><strong>Attacker on the same Wi-Fi</strong><span className="small muted">or a dodgy router / ISP</span></div>
        <div className="eaves-node"><Server size={22} /><strong>Bank server</strong></div>
        <motion.div className={`envelope ${secure ? 'sealed' : ''}`} animate={{ left: pos }} transition={{ duration: phase === 'idle' ? 0 : 0.9, ease: 'easeInOut' }}>
          {secure ? <Lock size={16} /> : <Unlock size={16} />}
        </motion.div>
      </div>

      <div className="two-col eaves-views">
        <div className="eaves-view eve-view">
          <h4><Eye size={16} /> What the attacker sees</h4>
          {phase === 'idle' ? (
            <p className="muted small">Press Send.</p>
          ) : secure ? (
            <>
              <pre className="mono">{`TLS record: application data (type 0x17)\nlength: ${msg.length + 22} bytes\n${cipher}`}</pre>
              <p className="small">Only gibberish. They can still see <strong>which server</strong> (IP address, and usually the name via SNI), <strong>when</strong>, and <strong>roughly how much</strong> data, but not the content.</p>
            </>
          ) : (
            <>
              <pre className="mono">{`POST /transfer HTTP/1.1\nHost: mybank.example\nCookie: session=8f2a91c0d4\n\n${msg}`}</pre>
              <p className="small bad">Everything is readable, including your PIN and your login cookie, which they can copy to log in as you.</p>
            </>
          )}
          {tamper && phase !== 'idle' && (
            <p className="small">
              <strong>Attacker changes it to:</strong>{' '}
              <code>{secure ? cipherT.slice(0, 30) + '…' : tampered}</code>
              {secure && ' (flips some encrypted bytes blindly)'}
            </p>
          )}
        </div>
        <div className={`eaves-view server-view ${reached ? (secure && tamper ? 'alert' : !secure && tamper ? 'bad' : 'ok') : ''}`}>
          <h4><Server size={16} /> What the bank receives</h4>
          {!reached ? (
            <p className="muted small">Waiting…</p>
          ) : secure && tamper ? (
            <>
              <p><XCircle size={16} className="bad" /> <strong>Integrity check failed.</strong> The authentication tag doesn’t match the modified bytes.</p>
              <p className="small">TLS sends a <code>bad_record_mac</code> alert and closes the connection. The forged transfer never happens. Your app would just retry.</p>
            </>
          ) : (
            <>
              <pre className="mono">{tamper ? tampered : msg}</pre>
              {tamper ? (
                <p className="small bad"><XCircle size={15} /> The bank has no way to know the message was altered. ₹50,000 goes to the attacker.</p>
              ) : secure ? (
                <p className="small good"><CheckCircle2 size={15} /> Decrypted, verified untampered, and it came from the real bank server (thanks to the certificate).</p>
              ) : (
                <p className="small">It arrived, but it was readable by everyone along the way.</p>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Diffie–Hellman as paint mixing + the real modular arithmetic        */
/* ------------------------------------------------------------------ */
const hex = (c) => `rgb(${c.map((v) => Math.round(v)).join(',')})`;
// Geometric mean behaves like mixing pigments (yellow + blue → green), unlike averaging light.
const mix = (...cs) => [0, 1, 2].map((k) => Math.pow(cs.reduce((p, c) => p * Math.max(1, c[k]), 1), 1 / cs.length));
const COMMON = [242, 201, 76];
const SECRETS_A = [[214, 48, 49], [255, 120, 30], [190, 40, 140]];
const SECRETS_B = [[30, 90, 220], [20, 150, 120], [90, 50, 200]];
const STEPS = [
  'Alice and Bob agree on a common paint colour, in public. Everyone, including the eavesdropper Eve, sees it.',
  'Each secretly picks a private colour and never shares it.',
  'Each mixes the common colour with their own secret.',
  'They swap the mixtures in public. Eve sees both mixtures, but un-mixing paint is practically impossible.',
  'Each adds their own secret to the mixture they received. Both end up with exactly the same colour: the shared secret. Eve can’t make it.',
];

function Blob({ c, label, lock, faded }) {
  return (
    <div className={`blob-wrap ${faded ? 'faded' : ''}`}>
      <motion.div className="blob" style={{ background: hex(c) }} initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 18 }}>
        {lock && <Lock size={14} />}
      </motion.div>
      <span>{label}</span>
    </div>
  );
}

function modpow(base, exp, mod) {
  let r = 1n;
  let b = BigInt(base) % BigInt(mod);
  let e = BigInt(exp);
  const m = BigInt(mod);
  while (e > 0n) {
    if (e & 1n) r = (r * b) % m;
    b = (b * b) % m;
    e >>= 1n;
  }
  return Number(r);
}

export function PaintMixing() {
  const [step, setStep] = useState(0);
  const [ai, setAi] = useState(0);
  const [bi, setBi] = useState(0);
  const [a, setA] = useState(6);
  const [b, setB] = useState(15);
  const sa = SECRETS_A[ai];
  const sb = SECRETS_B[bi];
  const mixA = mix(COMMON, sa);
  const mixB = mix(COMMON, sb);
  const final = mix(COMMON, sa, sb);
  const eve = mix(mixA, mixB);
  const g = 5;
  const p = 23;
  const A = modpow(g, a, p);
  const B = modpow(g, b, p);
  const sA = modpow(B, a, p);
  const sB = modpow(A, b, p);

  return (
    <div className="dh">
      <div className="dh-stage">
        <div className="dh-col">
          <h4>Alice (your browser)</h4>
          {step >= 0 && <Blob c={COMMON} label="common" />}
          {step >= 1 && <Blob c={sa} label="her secret" lock />}
          {step >= 2 && <Blob c={mixA} label="common + secret" />}
          {step >= 3 && <Blob c={mixB} label="received from Bob" />}
          {step >= 4 && <Blob c={final} label="shared secret" lock />}
          {step === 1 && (
            <div className="row swatches">
              {SECRETS_A.map((c, i) => (
                <button key={i} className={`swatch ${ai === i ? 'on' : ''}`} style={{ background: hex(c) }} onClick={() => setAi(i)} aria-label={`Alice secret ${i + 1}`} />
              ))}
            </div>
          )}
        </div>
        <div className="dh-col public">
          <h4><Eye size={15} /> Public: Eve sees this</h4>
          <Blob c={COMMON} label="common" />
          {step >= 3 && <Blob c={mixA} label="Alice’s mixture" />}
          {step >= 3 && <Blob c={mixB} label="Bob’s mixture" />}
          {step >= 4 && (
            <div className="eve-try">
              <Blob c={eve} label="Eve mixes them: wrong colour" faded />
            </div>
          )}
        </div>
        <div className="dh-col">
          <h4>Bob (the server)</h4>
          {step >= 0 && <Blob c={COMMON} label="common" />}
          {step >= 1 && <Blob c={sb} label="his secret" lock />}
          {step >= 2 && <Blob c={mixB} label="common + secret" />}
          {step >= 3 && <Blob c={mixA} label="received from Alice" />}
          {step >= 4 && <Blob c={final} label="shared secret" lock />}
          {step === 1 && (
            <div className="row swatches">
              {SECRETS_B.map((c, i) => (
                <button key={i} className={`swatch ${bi === i ? 'on' : ''}`} style={{ background: hex(c) }} onClick={() => setBi(i)} aria-label={`Bob secret ${i + 1}`} />
              ))}
            </div>
          )}
        </div>
      </div>
      <div className="dh-controls">
        <p className="dh-text">
          <strong>Step {step + 1} of 5.</strong> {STEPS[step]}
          {step === 1 && ' Click the swatches to choose different secrets.'}
        </p>
        <div className="row">
          <button className="icon-btn" onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0} aria-label="Previous">
            <RotateCcw size={15} />
          </button>
          <button className="btn primary" onClick={() => setStep((s) => (s >= 4 ? 0 : s + 1))}>
            {step >= 4 ? 'Start over' : 'Next step'} {step < 4 && <ChevronRight size={15} />}
          </button>
        </div>
      </div>

      <div className="dh-math">
        <h4>The real maths (with tiny numbers)</h4>
        <p className="small">Public: generator <code>g = {g}</code>, prime <code>p = {p}</code>. Drag the secret numbers.</p>
        <div className="two-col">
          <div>
            <label className="slider-field">Alice’s secret a <input type="range" min={1} max={22} value={a} onChange={(e) => setA(Number(e.target.value))} /> <b>{a}</b></label>
            <p className="mono small">sends A = {g}^{a} mod {p} = <b>{A}</b></p>
            <p className="mono small">computes B^a = {B}^{a} mod {p} = <b className="good">{sA}</b></p>
          </div>
          <div>
            <label className="slider-field">Bob’s secret b <input type="range" min={1} max={22} value={b} onChange={(e) => setB(Number(e.target.value))} /> <b>{b}</b></label>
            <p className="mono small">sends B = {g}^{b} mod {p} = <b>{B}</b></p>
            <p className="mono small">computes A^b = {A}^{b} mod {p} = <b className="good">{sB}</b></p>
          </div>
        </div>
        <p className="small">
          Both get <b className="good">{sA}</b>, because (g<sup>b</sup>)<sup>a</sup> = (g<sup>a</sup>)<sup>b</sup>. Eve sees g, p, A = {A} and B = {B}. With p = 23 she could just try every number, but real TLS uses
          elliptic-curve versions (X25519) with secrets around 2<sup>255</sup>, which would take longer than the age of the universe to brute-force.
        </p>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Certificate chain verification                                     */
/* ------------------------------------------------------------------ */
const CERT_SCENARIOS = {
  ok: { label: 'Valid' },
  expired: { label: 'Expired' },
  name: { label: 'Wrong name' },
  self: { label: 'Self-signed' },
};

function certs(sc) {
  const leaf = {
    title: 'Leaf certificate',
    rows: [
      ['Subject', sc === 'name' ? 'CN=other-site.example' : 'CN=shop.example'],
      ['Alt names (SAN)', sc === 'name' ? 'other-site.example' : 'shop.example, www.shop.example'],
      ['Issuer', sc === 'self' ? 'CN=shop.example (itself!)' : 'Example Intermediate CA R7'],
      ['Valid', sc === 'expired' ? '2026-07-01 → 2026-10-29' : '2026-09-01 → 2027-02-28'],
      ['Public key', 'ECDSA P-256, 04:a1:9c:…'],
    ],
  };
  const inter = { title: 'Intermediate CA', rows: [['Subject', 'Example Intermediate CA R7'], ['Issuer', 'Example Root CA X1'], ['Valid', '2024-03-13 → 2027-03-12']] };
  const root = { title: 'Root CA (in your device’s trust store)', rows: [['Subject', 'Example Root CA X1'], ['Issuer', 'itself (roots are self-signed)'], ['Valid', '2015-06-04 → 2035-06-04']] };
  return sc === 'self' ? [leaf] : [leaf, inter, root];
}

const CHECKS = [
  { id: 'sig', text: 'Leaf is signed by the intermediate (verify signature with its public key)', fails: [] },
  { id: 'chain', text: 'Chain ends at a root CA your device already trusts', fails: ['self'], error: 'NET::ERR_CERT_AUTHORITY_INVALID', why: 'Anyone can make a self-signed certificate for any name. Nobody trusted vouches for it, so the browser can’t tell the real site from an impostor.' },
  { id: 'name', text: 'The name you typed (shop.example) is listed in the certificate', fails: ['name'], error: 'NET::ERR_CERT_COMMON_NAME_INVALID', why: 'A perfectly valid certificate for a different site. It might be a misconfigured server, or someone redirecting you to their own server.' },
  { id: 'date', text: 'Today (2026-11-16) is inside the validity period', fails: ['expired'], error: 'NET::ERR_CERT_DATE_INVALID', why: 'Expired certificates are refused because old keys may have leaked. This one expired on 2026-10-29; someone forgot to renew it (automate it with ACME / Let’s Encrypt!).' },
  { id: 'proof', text: 'Server proved it holds the private key (CertificateVerify signature)', fails: [] },
];

export function CertChain() {
  const [sc, setSc] = useState('ok');
  const [k, setK] = useState(-1);
  const failAt = CHECKS.findIndex((c) => c.fails.includes(sc));
  const stopAt = failAt === -1 ? CHECKS.length - 1 : failAt;

  useEffect(() => {
    if (k < 0 || k >= stopAt) return undefined;
    const t = setTimeout(() => setK((x) => x + 1), 650);
    return () => clearTimeout(t);
  }, [k, stopAt]);

  const done = k >= stopAt;
  const failed = done && failAt !== -1;
  const list = certs(sc);

  return (
    <div className="certs">
      <div className="row" style={{ marginBottom: '1rem' }}>
        <span className="small muted">Server sends:</span>
        <Segmented options={Object.entries(CERT_SCENARIOS).map(([v, o]) => ({ value: v, label: o.label }))} value={sc} onChange={(v) => { setSc(v); setK(-1); }} label="Certificate scenario" size="sm" />
        <button className="btn primary" onClick={() => setK(0)}>
          <ShieldCheck size={15} /> Verify like a browser
        </button>
      </div>
      <div className="certs-grid">
        <div className="chain">
          {list.map((c, i) => (
            <div key={c.title}>
              <div className={`cert-card ${i === 0 ? 'leaf' : ''}`}>
                <h4>{c.title}</h4>
                <table className="fields">
                  <tbody>
                    {c.rows.map(([a, b]) => (
                      <tr key={a}>
                        <th>{a}</th>
                        <td className={(sc === 'expired' && a === 'Valid' && i === 0) || (sc === 'name' && a !== 'Issuer' && i === 0 && a !== 'Valid' && a !== 'Public key') || (sc === 'self' && a === 'Issuer') ? 'bad' : ''}>{b}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {i < list.length - 1 && <div className="chain-link">↑ signed by the certificate below</div>}
            </div>
          ))}
        </div>
        <div className="checks">
          {CHECKS.map((c, i) => {
            const state = k < i ? 'todo' : i === failAt ? 'fail' : i <= stopAt ? 'pass' : 'todo';
            return (
              <div key={c.id} className={`check ${state}`}>
                {state === 'pass' ? <CheckCircle2 size={18} /> : state === 'fail' ? <XCircle size={18} /> : <span className="check-dot" />}
                <span>{c.text}</span>
              </div>
            );
          })}
          <AnimatePresence>
            {done && (
              <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className={`browser-result ${failed ? 'fail' : 'ok'}`}>
                {failed ? (
                  <>
                    <strong>⚠ Your connection is not private</strong>
                    <code>{CHECKS[failAt].error}</code>
                    <p className="small">{CHECKS[failAt].why}</p>
                  </>
                ) : (
                  <>
                    <strong><Lock size={15} /> Connection secure</strong>
                    <p className="small">Every check passed. The browser now trusts that it is really talking to shop.example. Browsers also check revocation and Certificate Transparency logs.</p>
                  </>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Cipher suite anatomy                                               */
/* ------------------------------------------------------------------ */
const SUITES = {
  '1.3': {
    parts: [
      ['TLS', 'Protocol name.'],
      ['AES_128', 'Bulk encryption: AES with a 128-bit key encrypts all your actual data. Symmetric (same key on both sides) and extremely fast; most CPUs have AES instructions built in.'],
      ['GCM', 'Mode: Galois/Counter Mode, an AEAD (Authenticated Encryption with Associated Data). It encrypts and produces a 16-byte tag that detects any tampering, in one step.'],
      ['SHA256', 'Hash function used by HKDF to derive all the session keys from the shared secret, and to hash the handshake transcript.'],
    ],
    note: 'TLS 1.3 suites don’t name the key exchange or the signature, because those are negotiated separately (key_share and signature_algorithms) and key exchange is always ephemeral (EC)DHE. Only five suites exist.',
  },
  '1.2': {
    parts: [
      ['TLS', 'Protocol name.'],
      ['ECDHE', 'Key exchange: Elliptic-Curve Diffie–Hellman, Ephemeral (fresh keys every connection), giving forward secrecy. Older suites used plain RSA key exchange, which has no forward secrecy and was removed in TLS 1.3.'],
      ['RSA', 'Authentication: the server’s certificate key type, used to sign the key exchange.'],
      ['WITH', 'Separator.'],
      ['AES_128_GCM', 'Bulk cipher + AEAD mode, same as in TLS 1.3.'],
      ['SHA256', 'Hash used for the PRF (key derivation).'],
    ],
    note: 'TLS 1.2 packs everything into the name, which led to hundreds of combinations, many of them weak (RC4, 3DES, CBC modes, export ciphers). TLS 1.3 removed all of them.',
  },
};

export function CipherSuite() {
  const [v, setV] = useState('1.3');
  const [sel, setSel] = useState(1);
  const s = SUITES[v];
  return (
    <div className="suite">
      <Segmented options={[{ value: '1.3', label: 'TLS 1.3 suite' }, { value: '1.2', label: 'TLS 1.2 suite' }]} value={v} onChange={(x) => { setV(x); setSel(1); }} label="Version" size="sm" />
      <div className="suite-name" role="group" aria-label="Cipher suite parts">
        {s.parts.map(([p], i) => (
          <span key={i}>
            <button className={`suite-part ${sel === i ? 'on' : ''}`} onClick={() => setSel(i)}>{p}</button>
            {i < s.parts.length - 1 && <span className="suite-sep">_</span>}
          </span>
        ))}
      </div>
      <p className="suite-detail"><strong className="mono">{s.parts[sel][0]}</strong>: {s.parts[sel][1]}</p>
      <p className="small muted">{s.note}</p>
    </div>
  );
}
