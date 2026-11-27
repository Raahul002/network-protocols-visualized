import { useState } from 'react';
import { motion } from 'framer-motion';
import { Segmented } from '../components/ui.jsx';

const LAYERS = [
  {
    id: 'app',
    name: 'Application',
    job: 'What the app wants to say: “give me this page”, “what is the IP of this name?”, “new chat message”.',
    items: [
      { id: 'h1', label: 'HTTP/1.1', color: 'var(--http)', link: 'http' },
      { id: 'h2', label: 'HTTP/2', color: 'var(--http)', link: 'http' },
      { id: 'h3', label: 'HTTP/3', color: 'var(--http)', link: 'http' },
      { id: 'ws', label: 'WebSocket', color: 'var(--ws)', link: 'websockets' },
      { id: 'dns', label: 'DNS', color: 'var(--dns)', link: 'dns' },
    ],
  },
  {
    id: 'sec',
    name: 'Security',
    job: 'Encrypts the conversation, proves the server is who it claims to be, and detects tampering.',
    items: [{ id: 'tls', label: 'TLS 1.2 / 1.3', color: 'var(--tls)', link: 'tls' }],
  },
  {
    id: 'transport',
    name: 'Transport',
    job: 'Gets data to the right program (port) on the other machine. TCP and QUIC also make delivery reliable and ordered.',
    items: [
      { id: 'quic', label: 'QUIC (has TLS 1.3 inside)', color: 'var(--http)', link: 'http' },
      { id: 'tcp', label: 'TCP', color: 'var(--tcp)', link: 'tcp-udp' },
      { id: 'udp', label: 'UDP', color: 'var(--udp)', link: 'tcp-udp' },
    ],
  },
  {
    id: 'net',
    name: 'Network',
    job: 'Moves packets from one machine to another across many routers, using IP addresses. Best effort: packets can be lost or reordered.',
    items: [{ id: 'ip', label: 'IP (IPv4 / IPv6)', color: 'var(--ip)' }],
  },
  {
    id: 'link',
    name: 'Link',
    job: 'Moves bits across one hop: your Wi-Fi to your router, or a fibre cable between two routers.',
    items: [{ id: 'eth', label: 'Wi-Fi, Ethernet, 4G/5G', color: 'var(--ink-2)' }],
  },
];

const PATHS = {
  h1: { name: 'HTTP/1.1', ids: ['h1', 'tls', 'tcp', 'ip', 'eth'], text: 'Classic HTTPS: HTTP/1.1 text inside TLS, inside TCP. Browsers open up to ~6 TCP connections per site to fetch files in parallel.' },
  h2: { name: 'HTTP/2', ids: ['h2', 'tls', 'tcp', 'ip', 'eth'], text: 'Same stack as HTTP/1.1, but HTTP/2 sends many requests at once over ONE TCP connection, chopped into binary frames.' },
  h3: { name: 'HTTP/3', ids: ['h3', 'quic', 'udp', 'ip', 'eth'], text: 'HTTP/3 skips TCP entirely. QUIC rebuilds reliability on top of UDP and has TLS 1.3 built in, so the security layer is merged into transport.' },
  ws: { name: 'WebSocket', ids: ['ws', 'h1', 'tls', 'tcp', 'ip', 'eth'], text: 'A WebSocket starts life as an HTTP/1.1 request (“please upgrade”), then the same TLS + TCP connection is reused for two-way messages.' },
  dns: { name: 'DNS', ids: ['dns', 'udp', 'ip', 'eth'], text: 'Classic DNS is one small question and one small answer, so it uses UDP (port 53). It falls back to TCP for large answers.' },
  doh: { name: 'DNS over HTTPS', ids: ['dns', 'h2', 'tls', 'tcp', 'ip', 'eth'], text: 'DNS over HTTPS hides your DNS lookups inside normal-looking HTTPS traffic, so people on your network can’t read or tamper with them.' },
};

export default function LayerStack() {
  const [path, setPath] = useState('h2');
  const [picked, setPicked] = useState(null);
  const p = PATHS[path];
  const all = LAYERS.flatMap((l) => l.items);
  const pickedItem = all.find((i) => i.id === picked);

  return (
    <div className="stack-sim">
      <div className="row" style={{ marginBottom: '0.9rem' }}>
        <span className="muted small">Show the stack for:</span>
        <Segmented
          options={Object.entries(PATHS).map(([k, v]) => ({ value: k, label: v.name }))}
          value={path}
          onChange={(v) => {
            setPath(v);
            setPicked(null);
          }}
          label="Protocol path"
          size="sm"
        />
      </div>

      <div className="layers">
        {LAYERS.map((layer) => {
          const inPath = layer.items.some((i) => p.ids.includes(i.id));
          return (
            <div key={layer.id} className={`layer ${inPath ? 'in' : 'out'}`}>
              <div className="layer-name">
                <strong>{layer.name}</strong>
                <span>{layer.job}</span>
              </div>
              <div className="layer-items">
                {layer.items.map((it) => {
                  const on = p.ids.includes(it.id);
                  return (
                    <motion.button
                      layout
                      key={it.id}
                      className={`layer-chip ${on ? 'on' : ''} ${picked === it.id ? 'picked' : ''}`}
                      style={{ '--lc': it.color }}
                      onClick={() => setPicked(picked === it.id ? null : it.id)}
                      animate={{ scale: on ? 1 : 0.96 }}
                    >
                      {on && <span className="layer-order">{p.ids.indexOf(it.id) + 1}</span>}
                      {it.label}
                    </motion.button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      <div className="stack-explain">
        <p>
          <strong>{p.name}:</strong> {p.text}
        </p>
        <p className="mono small">{p.ids.map((id) => all.find((a) => a.id === id).label.split(' (')[0]).join('  ⟶  ')}</p>
        {pickedItem && (
          <p className="small">
            You picked <strong>{pickedItem.label}</strong>.{' '}
            {pickedItem.link ? (
              <a href={`#/${pickedItem.link}`}>Open its lesson</a>
            ) : (
              'IP and the link layer are the roads every protocol here travels on; this course focuses on the layers above them.'
            )}
          </p>
        )}
      </div>
    </div>
  );
}
