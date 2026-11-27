import { Laptop, BookOpen, Server } from 'lucide-react';
import SequencePlayer from '../components/SequencePlayer.jsx';
import ConceptGrid from '../components/ConceptGrid.jsx';
import { Section, Analogy } from '../components/ui.jsx';
import LayerStack from '../sims/LayerStack.jsx';
import Encapsulation from '../sims/Encapsulation.jsx';
import { TOPICS } from '../data/topics.js';

const lanes = [
  { id: 'b', label: 'Your browser', sub: 'client', icon: Laptop },
  { id: 'r', label: 'DNS resolver', sub: 'e.g. 1.1.1.1', icon: BookOpen },
  { id: 's', label: 'Web server', sub: 'shop.example', icon: Server },
];

const L = (id, text) => <a href={`#/${id}`}>{text}</a>;

const journey = [
  {
    from: 'b', to: 'b', label: 'check caches', title: 'You press Enter',
    text: <p>You typed <code>https://shop.example</code>. Before touching the network, the browser checks its own memory: do I already know this site’s IP address? Is there a cached copy of the page? Must this site always use HTTPS (HSTS)? Here, nothing is cached, so the real work begins.</p>,
  },
  {
    from: 'b', to: 'r', label: 'A? shop.example', tag: 'DNS', color: 'var(--dns)', title: 'Ask DNS: what is the IP address?',
    text: <><p>Computers route by numbers (IP addresses), not names. The browser asks a DNS resolver, a kind of phone-book service run by your ISP or by providers like Cloudflare (1.1.1.1) or Google (8.8.8.8).</p><p>This tiny question travels over <strong>UDP</strong>: one packet out, one packet back, no setup needed. {L('dns', 'DNS lesson')}</p></>,
    fields: [['Protocol', 'DNS over UDP, port 53'], ['Question', 'shop.example, type A (IPv4)']],
  },
  {
    from: 'r', to: 'b', label: '203.0.113.10', tag: 'DNS', color: 'var(--dns)', title: 'DNS answers with an address',
    text: <p>The resolver may have had to ask the root, <code>.example</code> and the site’s own name servers. That chain is animated in the DNS lesson. The answer comes back with a <strong>TTL</strong> (time to live) so everyone can cache it.</p>,
    fields: [['Answer', 'shop.example A 203.0.113.10'], ['TTL', '300 seconds']],
  },
  {
    from: 'b', to: 's', label: 'SYN', tag: 'TCP', color: 'var(--tcp)', title: 'TCP handshake, part 1: “Can we talk?”',
    states: { b: 'SYN_SENT', s: 'LISTEN' },
    text: <p>Now the browser opens a <strong>TCP</strong> connection to port 443 on the server. TCP is the reliable delivery service: before sending data, both sides agree on starting sequence numbers. {L('tcp-udp', 'TCP lesson')}</p>,
    fields: [['Flags', 'SYN'], ['Seq', '1000 (random start)'], ['To port', '443 (HTTPS)']],
  },
  {
    from: 's', to: 'b', label: 'SYN-ACK', tag: 'TCP', color: 'var(--tcp)', title: 'Part 2: “Yes, and here’s my number”',
    states: { s: 'SYN_RCVD' },
    text: <p>The server agrees, acknowledges the browser’s number (1000 + 1) and sends its own starting number.</p>,
    fields: [['Flags', 'SYN, ACK'], ['Seq', '5000'], ['Ack', '1001']],
  },
  {
    from: 'b', to: 's', label: 'ACK', tag: 'TCP', color: 'var(--tcp)', title: 'Part 3: “Got it.” Connection open',
    states: { b: 'ESTABLISHED', s: 'ESTABLISHED' },
    text: <p>Three messages, one full round trip. The pipe is open, but anyone on the path (café Wi-Fi, your ISP) could still read everything sent through it.</p>,
    fields: [['Flags', 'ACK'], ['Ack', '5001']],
  },
  {
    from: 'b', to: 's', label: 'ClientHello', tag: 'TLS', color: 'var(--tls)', title: 'TLS: let’s agree on secret keys',
    text: <p>The browser starts the <strong>TLS 1.3</strong> handshake: “Here are the ciphers I support, here is my half of a key exchange, I want to talk to <code>shop.example</code>, and I speak HTTP/2.” {L('tls', 'TLS lesson')}</p>,
    fields: [['Key share', 'X25519 public value'], ['SNI', 'shop.example'], ['ALPN', 'h2, http/1.1']],
  },
  {
    from: 's', to: 'b', label: 'ServerHello+Cert', tag: 'TLS', color: 'var(--tls)', encrypted: true, title: 'Server: my key half, my ID card, my signature',
    text: <p>The server sends its half of the key exchange. Both sides can now compute the same secret, so everything after ServerHello is already encrypted. The server proves its identity with a <strong>certificate</strong> signed by a trusted authority, and signs the handshake with its private key.</p>,
    fields: [['Chosen cipher', 'TLS_AES_128_GCM_SHA256'], ['Certificate', 'CN=shop.example, issued by an intermediate CA'], ['ALPN chosen', 'h2']],
  },
  {
    from: 'b', to: 's', label: 'Finished', tag: 'TLS', color: 'var(--tls)', encrypted: true, title: 'Browser checks the certificate and finishes',
    states: { b: 'SECURE', s: 'SECURE' },
    text: <p>The browser verified the certificate chain and hostname. Both sides confirm the handshake wasn’t tampered with. From now on every byte is encrypted and tamper-evident. That was one more round trip.</p>,
  },
  {
    from: 'b', to: 's', label: 'GET /', tag: 'HTTP', color: 'var(--http)', encrypted: true, title: 'Finally: the actual request',
    text: <p>Now the browser sends what you actually wanted: an <strong>HTTP</strong> request for the home page. Since TLS picked HTTP/2, the request is a compact binary HEADERS frame on stream 1. {L('http', 'HTTP lesson')}</p>,
    fields: [[':method', 'GET'], [':path', '/'], [':authority', 'shop.example'], ['Stream', '1']],
  },
  {
    from: 's', to: 'b', label: '200 OK + HTML', tag: 'HTTP', color: 'var(--http)', encrypted: true, title: 'The page arrives',
    text: <p>The server replies with status <code>200 OK</code> and the HTML. The browser starts drawing the page and discovers it also needs CSS, JavaScript and images.</p>,
  },
  {
    from: 'b', to: 's', label: 'GET css, js, img…', tag: 'HTTP/2', color: 'var(--http)', encrypted: true, title: 'Many files, one connection',
    text: <p>With HTTP/2, all those requests go out at once on the same connection as separate <strong>streams</strong>, and the responses come back interleaved. With HTTP/1.1, the browser would have needed several TCP connections, each fetching one file at a time.</p>,
  },
  {
    from: 'b', to: 's', label: 'Upgrade: websocket', tag: 'WebSocket', color: 'var(--ws)', encrypted: true, title: 'The page wants live updates',
    text: <p>The page’s JavaScript runs <code>new WebSocket("wss://shop.example/live")</code>. That starts as an HTTP request asking to upgrade to a permanent two-way channel. {L('websockets', 'WebSocket lesson')}</p>,
  },
  {
    from: 's', to: 'b', label: '101 Switching', tag: 'WebSocket', color: 'var(--ws)', encrypted: true, title: 'Server agrees to switch protocols',
    states: { b: 'WS OPEN', s: 'WS OPEN' },
    text: <p>Status <code>101 Switching Protocols</code>. The connection stops speaking HTTP and starts speaking WebSocket frames.</p>,
  },
  {
    from: 's', to: 'b', label: 'frame: stock=3', tag: 'WebSocket', color: 'var(--ws)', encrypted: true, title: 'Server pushes data without being asked',
    text: <p>Whenever something changes (“only 3 left in stock!”), the server sends a tiny frame immediately. No new request, no repeated headers, just a few bytes of framing.</p>,
  },
];

const journeyScenario = {
  id: 'journey',
  name: 'Opening https://shop.example',
  steps: journey,
  brackets: [
    { from: 1, to: 2, label: 'DNS' },
    { from: 3, to: 5, label: 'TCP' },
    { from: 6, to: 8, label: 'TLS' },
    { from: 9, to: 11, label: 'HTTP' },
    { from: 12, to: 14, label: 'WS' },
  ],
  intro: (
    <>
      <p>Opening a secure website takes five protocols taking turns, usually in well under a second.</p>
      <p>Here it is slowed down, one message at a time. Click any arrow for details, or use the → key.</p>
    </>
  ),
  outro: (
    <p>
      <strong>Count the round trips</strong> before the first byte of the page: DNS (1) + TCP (1) + TLS (1) + HTTP (1) = 4. If the server is 100 ms away, that is 400 ms of waiting. HTTP/3 combines the TCP and TLS steps,
      saving a full round trip.
    </p>
  ),
};

const vocab = [
  { title: 'Packet', tagline: 'A small chunk of data with an address label', body: <p>Data is never sent as one huge blob. It is cut into packets (typically up to ~1,500 bytes on Ethernet/Wi-Fi). Each packet travels independently and may take a different route, arrive late, or get lost.</p> },
  { title: 'IP address', tagline: 'Which machine', body: <p>The postal address of a device on the internet, like <code>142.250.183.14</code> (IPv4) or <code>2001:db8::1</code> (IPv6). Routers forward packets based on it.</p> },
  { title: 'Port', tagline: 'Which program on that machine', body: <p>A number from 0–65535 that picks the right program. If the IP address is a building, the port is the flat number. Web servers listen on 443 (HTTPS) and 80 (HTTP); DNS uses 53.</p> },
  { title: 'Protocol', tagline: 'Agreed rules for a conversation', body: <p>A protocol says who speaks first, what each message looks like, and what to do when things go wrong. Both sides must follow the same rules, which is why they are published as open standards (RFCs).</p> },
  { title: 'Latency', tagline: 'How long one trip takes', body: <p>The delay for data to travel from A to B. It is limited by the speed of light in fibre (~200,000 km/s), so Mumbai → Virginia is at least ~65 ms one way, and more in practice.</p> },
  { title: 'RTT', tagline: 'Round-trip time: there and back', body: <p>Time for a message to go and a reply to return. Handshakes cost RTTs, which is why protocols like TLS 1.3 and QUIC try to remove them. Saving one RTT on a 150 ms link saves 150 ms on every new connection.</p> },
  { title: 'Bandwidth', tagline: 'How much per second', body: <p>The width of the pipe (e.g. 100 Mbit/s). Latency is how long the pipe is. For loading web pages, latency usually matters more than bandwidth because of all the back-and-forth.</p> },
  { title: 'Handshake', tagline: 'Setup messages before real data', body: <p>Messages exchanged to agree on something before the actual data flows: sequence numbers (TCP), encryption keys (TLS), or switching protocols (WebSocket).</p> },
  { title: 'Header vs payload', tagline: 'Envelope vs letter', body: <p>Every protocol adds a header (the envelope: addresses, numbers, flags) in front of its payload (the letter). Headers are overhead, so protocol designers try to keep them small.</p> },
  { title: 'Client and server', tagline: 'Who asks, who answers', body: <p>The client starts the conversation (your browser, app). The server waits for requests and answers (a website, an API). A machine can be both.</p> },
];

export default function Home() {
  return (
    <article className="home">
      <header className="lesson-head home-head">
        <h1 style={{ color: 'var(--ink)' }}>What really happens when you open a website?</h1>
        <p className="one-liner">
          Five protocols take turns, usually in under a second. Slow them down, click any message, and watch each one do its job.
        </p>
      </header>

      <SequencePlayer lanes={lanes} scenarios={[journeyScenario]} accent="var(--tcp)" autoPlay />

      <Section title="Words you’ll need" intro={<p>Click any word. These ten ideas come up in every lesson.</p>}>
        <ConceptGrid items={vocab} accent="var(--tcp)" />
      </Section>

      <Section
        title="The stack: who rides on whom"
        intro={
          <>
            <p>
              Networking is built in layers. Each layer solves one problem and trusts the layer below it to handle the rest. Pick a protocol to see which layers it travels through, and
              click any box to jump to its lesson.
            </p>
          </>
        }
      >
        <LayerStack />
      </Section>

      <Section
        title="Wrapping a message for the trip"
        intro={<p>Each layer puts the data from the layer above inside its own envelope. This is called <strong>encapsulation</strong>. Wrap the request layer by layer:</p>}
      >
        <Encapsulation />
        <Analogy title="Like posting a gift abroad">
          <p>
            You write a letter (HTTP), lock it in a tamper-proof box (TLS), put it in a numbered parcel so the pieces can be reassembled (TCP), stick on the city address (IP), and hand it
            to the local courier van (Wi-Fi/Ethernet). Each courier only reads the outer label it needs.
          </p>
        </Analogy>
      </Section>

      <Section title="Why so many protocols?" intro={<p>Because each one solves exactly one problem, and you can swap one without rewriting the others.</p>}>
        <div className="problem-map">
          {[
            ['Names are for humans, computers need numbers', 'DNS', 'dns', 'var(--dns)'],
            ['Packets get lost and arrive out of order', 'TCP (or QUIC)', 'tcp-udp', 'var(--tcp)'],
            ['Some apps prefer “fast” over “perfect”', 'UDP', 'tcp-udp', 'var(--udp)'],
            ['Anyone on the path can read and change data', 'TLS', 'tls', 'var(--tls)'],
            ['Pages need dozens of files, quickly', 'HTTP/2 and HTTP/3', 'http', 'var(--http)'],
            ['HTTP can’t push data from server to browser', 'WebSockets', 'websockets', 'var(--ws)'],
          ].map(([problem, sol, id, c]) => (
            <a key={problem} href={`#/${id}`} className="pm-row" style={{ '--pm': c }}>
              <span className="pm-problem">{problem}</span>
              <span className="pm-arrow" aria-hidden="true" />
              <span className="pm-solution">{sol}</span>
            </a>
          ))}
        </div>
      </Section>

      <Section title="Your learning route" intro={<p>Lessons build on each other, but each one stands alone. Every lesson has animations to play with, clickable diagrams, common myths and a short quiz.</p>}>
        <ol className="route-list">
          {TOPICS.filter((t) => t.id !== 'home').map((t) => (
            <li key={t.id} style={{ '--st': t.color }}>
              <a href={`#/${t.id}`}>
                <span className="rl-num">{t.num}</span>
                <span>
                  <strong>{t.title}</strong>
                  <span className="muted"> {t.short}</span>
                </span>
              </a>
            </li>
          ))}
        </ol>
      </Section>
    </article>
  );
}
