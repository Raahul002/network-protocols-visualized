import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Printer, Shuffle, ChevronLeft, ChevronRight } from 'lucide-react';
import Quiz from '../components/Quiz.jsx';
import { LessonHeader, Section, CompareTable, Segmented } from '../components/ui.jsx';
import { quiz as tcpQuiz } from './TcpUdp.jsx';
import { quiz as dnsQuiz } from './Dns.jsx';
import { quiz as tlsQuiz } from './Tls.jsx';
import { quiz as httpQuiz } from './Http.jsx';
import { quiz as wsQuiz } from './WebSockets.jsx';

const SHEET = [
  {
    id: 'tcp-udp', title: 'TCP vs UDP', color: 'var(--tcp)',
    points: [
      'TCP: 3-way handshake (SYN, SYN-ACK, ACK) = 1 RTT before data. Reliable, ordered byte stream. 20–60 byte header.',
      'UDP: no connection, no ACKs, no ordering. Datagrams keep their boundaries. 8 byte header.',
      'TCP ACK number = next byte expected (cumulative). 3 duplicate ACKs → fast retransmit; otherwise retransmission timeout.',
      'Flow control (receive window) protects the receiver; congestion control (cwnd: slow start, then +1 per RTT, halve on loss) protects the network.',
      'Head-of-line blocking: TCP holds later bytes until a lost one is resent.',
    ],
  },
  {
    id: 'dns', title: 'DNS', color: 'var(--dns)',
    points: [
      'Name → IP. Tree: root (.) → TLD (.com) → authoritative (example.com). Names are read right to left.',
      'Stub resolver (your OS) asks a recursive resolver, which asks root, TLD and authoritative servers iteratively and caches the answers.',
      'Cached for the record’s TTL. “Propagation delay” = caches expiring. Lower the TTL before a migration.',
      'UDP 53 (TCP 53 for big answers / zone transfers), DoT 853, DoH 443. DNSSEC signs answers but does not encrypt.',
      'Records: A, AAAA, CNAME, MX, NS, TXT, SOA, PTR, SRV, CAA, HTTPS (can advertise h3).',
    ],
  },
  {
    id: 'tls', title: 'TLS', color: 'var(--tls)',
    points: [
      'Gives confidentiality (encryption), integrity (AEAD tags), authentication (certificates).',
      'TLS 1.3: 1-RTT handshake; 0-RTT on resumption (replayable, so only for safe requests). TLS 1.2: 2-RTT.',
      'Ephemeral (EC)DHE key exchange gives forward secrecy; then fast symmetric AES-GCM / ChaCha20-Poly1305.',
      'Certificate chain: leaf → intermediate → root in the trust store. Checks: signature, name (SAN), dates, revocation; CertificateVerify proves the private key.',
      'SNI reveals the hostname (ECH hides it). ALPN picks h2 or http/1.1 inside the handshake.',
    ],
  },
  {
    id: 'http', title: 'HTTP/2 & HTTP/3', color: 'var(--http)',
    points: [
      'Same meaning in every version: methods, URLs, headers, status codes. Only the wire format changes.',
      'HTTP/1.1: text, one request at a time per connection, ~6 connections per site.',
      'HTTP/2: binary frames, many streams on one TCP connection, HPACK header compression. Still blocked by TCP packet loss.',
      'HTTP/3: QUIC over UDP with TLS 1.3 built in; 1-RTT (0-RTT) setup; independent streams; QPACK; survives IP changes (connection IDs).',
      'Browsers discover HTTP/3 via the Alt-Svc header or DNS HTTPS record, and fall back to HTTP/2 if UDP is blocked.',
    ],
  },
  {
    id: 'websockets', title: 'WebSockets', color: 'var(--ws)',
    points: [
      'Starts as HTTP/1.1 GET with Upgrade: websocket → 101 Switching Protocols. Then full-duplex frames over the same TCP/TLS connection.',
      'Sec-WebSocket-Accept = base64(SHA-1(key + 258EAFA5-E914-47DA-95CA-C5AB0DC85B11)).',
      'Frame header 2–14 bytes. Browser → server frames are masked (proxy safety, not encryption).',
      'Production needs: wss://, Origin check + auth, ping/pong heartbeats, reconnect with backoff, catch-up after reconnect.',
      'One-way server push → SSE. Rare updates → polling. Two-way, live → WebSocket.',
    ],
  },
];

const CARDS = [
  ['tcp-udp', 'What are the three messages of the TCP handshake?', 'SYN → SYN-ACK → ACK. It costs one round trip and synchronises sequence numbers.'],
  ['tcp-udp', 'What does “ack = 7001” mean?', 'I have every byte up to 7000; send byte 7001 next.'],
  ['tcp-udp', 'Name three things TCP gives you that UDP doesn’t.', 'Reliability (retransmission), ordering, flow control, congestion control, connection setup/teardown.'],
  ['tcp-udp', 'Why do video calls use UDP?', 'Late audio/video is useless; it’s better to skip a lost packet than wait for a resend.'],
  ['tcp-udp', 'What is head-of-line blocking in TCP?', 'Data that arrives after a lost packet is held back until the lost packet is resent, because TCP must deliver in order.'],
  ['tcp-udp', 'Flow control vs congestion control?', 'Flow control: don’t overflow the receiver (receive window). Congestion control: don’t overflow the network (congestion window).'],
  ['dns', 'Recursive resolver vs authoritative server?', 'Resolver: answers anyone by asking around and caching. Authoritative: the source of truth for its own zones only.'],
  ['dns', 'What does a root server answer for www.example.com?', 'A referral: “ask the .com TLD servers” (their names and addresses).'],
  ['dns', 'What is TTL in DNS?', 'How many seconds an answer may be cached. It controls how fast changes become visible.'],
  ['dns', 'A vs AAAA vs CNAME?', 'A: IPv4 address. AAAA: IPv6 address. CNAME: alias pointing to another name.'],
  ['dns', 'Why is DNS usually on UDP?', 'One small question and answer fit in single packets; a TCP handshake would add a round trip.'],
  ['dns', 'DNSSEC vs DoH?', 'DNSSEC proves answers are genuine (signatures). DoH encrypts the lookup so others can’t see or alter it.'],
  ['tls', 'The three guarantees of TLS?', 'Confidentiality, integrity, authentication.'],
  ['tls', 'Why both asymmetric and symmetric crypto?', 'Asymmetric safely agrees on a secret and proves identity; symmetric is fast enough for bulk data.'],
  ['tls', 'What is forward secrecy?', 'Session keys come from throw-away (ephemeral) DH keys, so stealing the server’s long-term key later can’t decrypt old recordings.'],
  ['tls', 'What does CertificateVerify prove?', 'That the server holds the private key matching the certificate’s public key.'],
  ['tls', 'Round trips: TLS 1.2 vs TLS 1.3?', 'TLS 1.2: 2. TLS 1.3: 1 (0 with resumption + early data).'],
  ['tls', 'What does SNI leak, and what fixes it?', 'The hostname you’re visiting. Encrypted Client Hello (ECH).'],
  ['http', 'What is an HTTP/2 stream?', 'An independent request/response exchange identified by a stream ID, interleaved with others on one connection as frames.'],
  ['http', 'Why can HTTP/2 be slow on lossy networks?', 'One TCP connection: any lost packet stalls every stream (TCP head-of-line blocking).'],
  ['http', 'What is QUIC?', 'A transport protocol over UDP with built-in TLS 1.3, streams, loss recovery and connection IDs. HTTP/3 runs on it.'],
  ['http', 'How does a browser know a site supports HTTP/3?', 'Alt-Svc: h3=":443" response header, or alpn="h3" in the DNS HTTPS record.'],
  ['http', 'What does HPACK do?', 'Compresses headers using a static table and a shared dynamic table, so repeated headers become 1 byte.'],
  ['http', 'What is connection migration?', 'A QUIC connection keeps working when your IP changes (Wi-Fi → 4G), because it’s identified by a connection ID.'],
  ['websockets', 'How does a WebSocket start?', 'HTTP GET with Upgrade: websocket and Sec-WebSocket-Key → server replies 101 Switching Protocols with Sec-WebSocket-Accept.'],
  ['websockets', 'Why are browser→server frames masked?', 'To stop crafted bytes from confusing broken proxies/caches. It is not encryption.'],
  ['websockets', 'SSE vs WebSocket?', 'SSE: one-way server→client over plain HTTP, auto-reconnect. WebSocket: two-way frames over an upgraded connection.'],
  ['websockets', 'What do close codes 1000 and 1006 mean?', '1000: normal closure. 1006: abnormal, no close frame (connection died).'],
  ['websockets', 'Why send ping/pong heartbeats?', 'Keep NATs/proxies from closing idle connections, and detect dead peers.'],
];

const TOPIC_COLORS = Object.fromEntries(SHEET.map((s) => [s.id, s.color]));
const TOPIC_NAMES = Object.fromEntries(SHEET.map((s) => [s.id, s.title]));

function Flashcards() {
  const [topic, setTopic] = useState('all');
  const [order, setOrder] = useState(() => CARDS.map((_, i) => i));
  const [i, setI] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const deck = order.filter((k) => topic === 'all' || CARDS[k][0] === topic);
  const card = CARDS[deck[Math.min(i, deck.length - 1)]];
  const go = (d) => {
    setFlipped(false);
    setI((x) => (x + d + deck.length) % deck.length);
  };
  const shuffle = () => {
    const a = [...order];
    for (let k = a.length - 1; k > 0; k--) {
      const j = Math.floor(Math.random() * (k + 1));
      [a[k], a[j]] = [a[j], a[k]];
    }
    setOrder(a);
    setI(0);
    setFlipped(false);
  };
  return (
    <div className="cards">
      <div className="row" style={{ marginBottom: '1rem' }}>
        <Segmented options={[{ value: 'all', label: 'All' }, ...SHEET.map((s) => ({ value: s.id, label: s.title, color: s.color }))]} value={topic} onChange={(v) => { setTopic(v); setI(0); setFlipped(false); }} label="Topic" size="sm" />
        <button className="btn small" onClick={shuffle}><Shuffle size={14} /> Shuffle</button>
      </div>
      <div className="card-stage">
        <button className="icon-btn" onClick={() => go(-1)} aria-label="Previous card"><ChevronLeft size={18} /></button>
        <button className={`flash ${flipped ? 'flipped' : ''}`} onClick={() => setFlipped((f) => !f)} style={{ '--fc': TOPIC_COLORS[card[0]] }} aria-label={flipped ? 'Answer side. Click to show question' : 'Question side. Click to show answer'}>
          <motion.div className="flash-inner" animate={{ rotateY: flipped ? 180 : 0 }} transition={{ duration: 0.45 }}>
            <div className="flash-face front">
              <span className="flash-topic">{TOPIC_NAMES[card[0]]}</span>
              <p>{card[1]}</p>
              <span className="flash-hint">Click to flip</span>
            </div>
            <div className="flash-face back">
              <span className="flash-topic">Answer</span>
              <p>{card[2]}</p>
            </div>
          </motion.div>
        </button>
        <button className="icon-btn" onClick={() => go(1)} aria-label="Next card"><ChevronRight size={18} /></button>
      </div>
      <p className="small muted" style={{ textAlign: 'center' }}>Card {Math.min(i, deck.length - 1) + 1} of {deck.length}</p>
    </div>
  );
}

export default function Revise() {
  const all = useMemo(() => [...tcpQuiz, ...dnsQuiz, ...tlsQuiz, ...httpQuiz, ...wsQuiz], []);
  const [mixed] = useState(() => {
    const a = [...all];
    for (let k = a.length - 1; k > 0; k--) {
      const j = Math.floor(Math.random() * (k + 1));
      [a[k], a[j]] = [a[j], a[k]];
    }
    return a;
  });
  return (
    <article>
      <LessonHeader num={6} title="Revise & Test" oneLiner="Everything on one page: a printable cheat sheet, flashcards, and a mixed test covering all five lessons." />

      <Section title="Cheat sheet" intro={<button className="btn" onClick={() => window.print()}><Printer size={15} /> Print or save as PDF</button>}>
        <div className="sheet">
          {SHEET.map((s) => (
            <div key={s.id} className="sheet-card" style={{ '--sc': s.color }}>
              <h3><a href={`#/${s.id}`}>{s.title}</a></h3>
              <ul>
                {s.points.map((p, i) => <li key={i}>{p}</li>)}
              </ul>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Numbers worth remembering">
        <div className="two-col">
          <CompareTable
            caption="Common ports"
            columns={['Service', 'Port', 'Transport']}
            rows={[
              ['DNS', '53', 'UDP (TCP for big answers)'],
              ['DNS over TLS', '853', 'TCP'],
              ['DNS over HTTPS', '443', 'TCP or UDP (HTTP/3)'],
              ['HTTP', '80', 'TCP'],
              ['HTTPS (HTTP/1.1, HTTP/2)', '443', 'TCP'],
              ['HTTPS (HTTP/3)', '443', 'UDP (QUIC)'],
              ['ws:// / wss://', '80 / 443', 'TCP'],
              ['SSH', '22', 'TCP'],
              ['NTP (time)', '123', 'UDP'],
            ]}
          />
          <CompareTable
            caption="Round trips before the first request"
            columns={['Setup', 'Round trips']}
            rows={[
              ['TCP handshake', '1'],
              ['TLS 1.2 on top', '+2 (total 3)'],
              ['TLS 1.3 on top', '+1 (total 2)'],
              ['QUIC (HTTP/3), first visit', '1 in total'],
              ['QUIC / TLS 1.3 with 0-RTT', '0 (request in first flight)'],
              ['DNS lookup (cold cache)', 'up to ~4 by the resolver'],
              ['WebSocket upgrade', '+1 after the connection is up'],
            ]}
          />
        </div>
      </Section>

      <Section title="Flashcards" intro={<p>Say the answer out loud before you flip. It works better than re-reading.</p>}>
        <Flashcards />
      </Section>

      <Section title={`Final test: ${mixed.length} mixed questions`} intro={<p>Questions from every lesson, in random order. Each answer comes with the explanation.</p>}>
        <Quiz questions={mixed} title="Mixed test" accent="var(--ink)" />
      </Section>

    </article>
  );
}
