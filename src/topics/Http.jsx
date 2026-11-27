import { useState } from 'react';
import { Laptop, Server } from 'lucide-react';
import SequencePlayer from '../components/SequencePlayer.jsx';
import HeaderDiagram from '../components/HeaderDiagram.jsx';
import ConceptGrid from '../components/ConceptGrid.jsx';
import Quiz from '../components/Quiz.jsx';
import Terminal from '../components/Terminal.jsx';
import { LessonHeader, Section, Analogy, Callout, CompareTable, MythList } from '../components/ui.jsx';
import { MultiplexSim, RttCompare, HpackDemo, ConnectionMigration, HttpAnatomy } from '../sims/HttpSims.jsx';

const R = 'var(--http)';
const lanes = [
  { id: 'c', label: 'Browser', icon: Laptop },
  { id: 's', label: 'Server', icon: Server },
];

const h1 = {
  id: 'h1',
  name: 'HTTP/1.1: one at a time',
  intro: <p>One HTTP/1.1 connection can carry many requests (keep-alive), but only <strong>one at a time</strong>: the browser must wait for each response to finish before sending the next request.</p>,
  steps: [
    { from: 'c', to: 's', label: 'GET /style.css', color: R, title: 'Request 1', text: <p>Plain text, ending with a blank line.</p> },
    { from: 's', to: 'c', label: '200 OK (style.css)', color: R, title: 'Response 1', text: <p>The whole response must arrive before the connection is free again.</p> },
    { from: 'c', to: 's', label: 'GET /app.js', color: R, title: 'Request 2, one round trip later', text: <p>Every file costs at least one full round trip of waiting.</p> },
    { from: 's', to: 'c', label: '200 OK (app.js, big)', color: R, title: 'A slow response blocks the line', text: <p>If app.js is large or slow to generate, everything queued behind it waits. This is <strong>HTTP-level head-of-line blocking</strong>.</p> },
    { from: 'c', to: 's', label: 'GET /logo.svg', color: R, title: 'Request 3', text: <p>Still waiting its turn.</p> },
    { from: 's', to: 'c', label: '200 OK (logo.svg)', color: R, title: 'Response 3', text: <p>Three files, three round trips on this connection.</p> },
  ],
  outro: <p>Browsers work around this by opening up to <strong>6 connections per site</strong>, each needing its own TCP + TLS handshake. Developers added hacks too: bundling all JS into one file, image sprites, and spreading assets across several domains (“domain sharding”).</p>,
};

const h2 = {
  id: 'h2',
  name: 'HTTP/2: streams on one connection',
  intro: <p>HTTP/2 cuts every message into small binary <strong>frames</strong>, each tagged with a <strong>stream ID</strong>. Many requests and responses share one connection at the same time, their frames interleaved.</p>,
  steps: [
    { from: 'c', to: 's', label: 'preface + SETTINGS', color: R, title: 'Connection preface', text: <p>Right after TLS (where ALPN chose <code>h2</code>) the client sends a fixed magic string and a SETTINGS frame: max concurrent streams, window sizes and so on.</p>, fields: [['Magic', 'PRI * HTTP/2.0\\r\\n\\r\\nSM\\r\\n\\r\\n'], ['SETTINGS', 'MAX_CONCURRENT_STREAMS=100, INITIAL_WINDOW_SIZE=6MB']] },
    { from: 's', to: 'c', label: 'SETTINGS', color: R, title: 'Server settings', text: <p>Each side acknowledges the other’s settings.</p> },
    { from: 'c', to: 's', label: 'HEADERS #1 style.css', color: R, title: 'Request on stream 1', text: <p>Client-started streams use odd numbers: 1, 3, 5…</p>, fields: [['Frame', 'HEADERS'], ['Stream', '1'], ['Headers (HPACK)', ':method GET, :path /style.css'], ['Flags', 'END_HEADERS, END_STREAM']] },
    { from: 'c', to: 's', label: 'HEADERS #3 app.js', color: R, title: 'Request on stream 3, no waiting', text: <p>Sent immediately. No need to wait for the first response.</p> },
    { from: 'c', to: 's', label: 'HEADERS #5 logo.svg', color: R, title: 'Request on stream 5', text: <p>All three requests are on their way within one round trip.</p> },
    { from: 's', to: 'c', label: 'HEADERS #3 (200)', color: R, title: 'Responses come in any order', text: <p>The server starts with app.js because it was ready first.</p> },
    { from: 's', to: 'c', label: 'DATA #1 (style.css)', color: R, title: 'Interleaved', text: <p>Frames from different streams take turns on the same connection.</p>, fields: [['Frame', 'DATA'], ['Stream', '1'], ['Flags', 'END_STREAM (style.css complete)']] },
    { from: 's', to: 'c', label: 'DATA #3 (part 1)', color: R, title: 'Big file in pieces', text: <p>app.js is split into several DATA frames so it can’t hog the connection.</p> },
    { from: 's', to: 'c', label: 'DATA #5 (logo.svg)', color: R, title: 'Small file finishes early', text: <p>logo.svg didn’t have to wait for app.js.</p> },
    { from: 's', to: 'c', label: 'DATA #3 (part 2, end)', color: R, title: 'Last piece', text: <p>All three files done, in about one round trip after the requests.</p> },
  ],
  outro: <p>HTTP-level head-of-line blocking is gone, and one connection means one handshake. But underneath it’s still one TCP byte stream: if any packet is lost, TCP holds back <em>all</em> streams until it’s resent. Try “1 lost packet” in the page-load race above.</p>,
};

const h3 = {
  id: 'h3',
  name: 'HTTP/3: QUIC over UDP',
  intro: <p>HTTP/3 runs on <strong>QUIC</strong>, a new transport on top of UDP. QUIC combines the transport and TLS 1.3 handshakes into one round trip, and knows about streams itself, so a lost packet only delays the stream it belonged to.</p>,
  brackets: [{ from: 0, to: 2, label: '1 RTT' }],
  steps: [
    { from: 'c', to: 's', label: 'Initial: ClientHello', color: 'var(--udp)', title: 'QUIC Initial packet (UDP port 443)', text: <p>A UDP datagram carrying a QUIC Initial packet, which contains a normal TLS 1.3 ClientHello with key share. The connection is identified by a random <strong>connection ID</strong>, not by IP and port.</p>, fields: [['Transport', 'UDP → port 443'], ['QUIC packet', 'Initial, DCID=0x7a3f91…'], ['Contains', 'TLS 1.3 ClientHello, ALPN=h3']] },
    { from: 's', to: 'c', label: 'ServerHello…Finished', color: 'var(--udp)', encrypted: true, title: 'Server completes crypto and transport setup together', text: <p>ServerHello, certificate and Finished, plus QUIC transport parameters, in one flight.</p> },
    { from: 'c', to: 's', label: 'Finished + GET / (stream 0)', color: R, encrypted: true, title: 'Request after just one round trip', text: <p>TCP + TLS 1.3 would have needed two round trips by now. QUIC encrypts almost everything, including packet numbers and most header fields.</p> },
    { from: 's', to: 'c', label: '200 OK (stream 0)', color: R, encrypted: true, title: 'Page arrives', text: <p>Client-initiated QUIC streams are numbered 0, 4, 8, 12…</p> },
    { from: 'c', to: 's', label: 'GET app.js (stream 4)', color: R, encrypted: true, title: 'More requests in parallel', text: <p>Multiplexed like HTTP/2.</p> },
    { from: 'c', to: 's', label: 'GET style.css (stream 8)', color: R, encrypted: true, title: 'Another stream', text: <p>Each stream is independent inside QUIC.</p> },
    { from: 's', to: 'c', label: 'pkt 9: stream 4 data', color: R, encrypted: true, lost: true, title: 'A packet for stream 4 is lost', text: <p>With TCP, everything behind this packet would now wait.</p> },
    { from: 's', to: 'c', label: 'pkt 10: stream 8 data', color: R, encrypted: true, title: 'Stream 8 is delivered anyway', text: <p>QUIC knows packet 10 belongs to stream 8, which has no gap, so style.css goes straight to the browser. No head-of-line blocking across streams.</p> },
    { from: 'c', to: 's', label: 'ACK 10 (9 missing)', color: 'var(--udp)', encrypted: true, title: 'Acknowledgement reveals the gap', text: <p>QUIC ACKs list ranges of received packets, much like TCP SACK.</p> },
    { from: 's', to: 'c', label: 'pkt 11: stream 4 again', color: R, encrypted: true, title: 'Lost data resent in a NEW packet number', text: <p>QUIC never reuses packet numbers, so it always knows whether an ACK refers to the original or the retransmission. That makes RTT measurement and loss recovery more precise than TCP.</p> },
  ],
};

const h2Frame = [
  [
    { name: 'Length', bits: 24, desc: 'Size of the frame payload in bytes (default max 16 KB).', example: '1460' },
    { name: 'Type', bits: 8, desc: '0x0 DATA, 0x1 HEADERS, 0x3 RST_STREAM, 0x4 SETTINGS, 0x6 PING, 0x7 GOAWAY, 0x8 WINDOW_UPDATE, 0x9 CONTINUATION…', example: '0x1 (HEADERS)' },
  ],
  [
    { name: 'Flags', bits: 8, desc: 'Type-specific booleans, e.g. END_STREAM (last frame of this message), END_HEADERS, ACK (for SETTINGS/PING).', example: 'END_STREAM | END_HEADERS' },
    { name: 'R', short: 'R', bits: 1, desc: 'Reserved bit, always 0.' },
    { name: 'Stream identifier', bits: 31, desc: 'Which stream this frame belongs to. 0 = the connection itself (SETTINGS, PING, GOAWAY). Odd = client-initiated, even = server-initiated. This single field is what makes multiplexing possible.', example: '3' },
  ],
  [{ name: 'Frame payload', bits: 32, variable: true, desc: 'HEADERS carry HPACK-compressed headers; DATA carries body bytes.' }],
];

const frames = [
  { title: 'HEADERS', tagline: 'Starts a request or response', body: <p>Carries the compressed headers, including pseudo-headers <code>:method</code>, <code>:path</code>, <code>:scheme</code>, <code>:authority</code> (request) and <code>:status</code> (response). Header names are always lowercase.</p> },
  { title: 'DATA', tagline: 'Body bytes', body: <p>The body, possibly split across many frames. The last one has the END_STREAM flag.</p> },
  { title: 'SETTINGS', tagline: 'Connection rules', body: <p>Exchanged at the start: max concurrent streams, max frame size, initial flow-control window, header table size.</p> },
  { title: 'WINDOW_UPDATE', tagline: 'Flow control per stream', body: <p>“You may send me N more bytes on stream X.” Prevents one big download from filling the receiver’s buffers and starving other streams.</p> },
  { title: 'RST_STREAM', tagline: 'Cancel one stream', body: <p>Cancel a single request (e.g. you scrolled away from an image) without closing the whole connection. In HTTP/1.1 the only way to cancel was to close the connection.</p> },
  { title: 'PING', tagline: 'Is the other side alive?', body: <p>Measures round-trip time and keeps idle connections open through NATs and firewalls.</p> },
  { title: 'GOAWAY', tagline: 'Graceful shutdown', body: <p>“Finish what you started, but don’t open new streams here.” Lets servers restart without failing requests mid-flight.</p> },
  { title: 'PRIORITY_UPDATE', tagline: 'What matters most', body: <p>Hints about which streams should go first (CSS before images). The original tree-based priorities were too complex and were replaced by a simpler scheme (RFC 9218: urgency + incremental).</p> },
  { title: 'PUSH_PROMISE', tagline: 'Server push (retired)', body: <p>Let the server send files before the browser asked. In practice it often pushed files the browser already had cached, so Chrome removed support in 2022. The replacement is <code>103 Early Hints</code>.</p> },
];

const quic = [
  { title: 'Why build on UDP?', tagline: 'Because TCP can’t change', body: <p>TCP lives inside every operating system kernel and is inspected by countless routers and firewalls (“middleboxes”). Changing it takes decades. UDP passes through almost everything and lets QUIC live in the app (browser/server), where it can be updated every few weeks.</p> },
  { title: 'Streams in the transport', tagline: 'No cross-stream blocking', body: <p>QUIC itself knows which bytes belong to which stream, so a loss only stalls the stream it hit. TCP only sees one byte stream and must stall everything.</p> },
  { title: 'Connection IDs', tagline: 'Survives network changes', body: <p>TCP connections are tied to (IP, port) pairs, so they die when your IP changes. QUIC uses connection IDs, so a connection can migrate from Wi-Fi to mobile data. See the demo below.</p> },
  { title: 'Encryption is built in', tagline: 'TLS 1.3 inside', body: <p>QUIC can’t run unencrypted. Even most header fields and ACKs are protected, so middleboxes can’t meddle with them (which is exactly what froze TCP’s evolution).</p> },
  { title: '1-RTT and 0-RTT', tagline: 'Fewer round trips', body: <p>Transport and crypto handshakes are one combined handshake. Returning visitors can send the request in the very first packet (0-RTT, with the same replay caveat as TLS 1.3).</p> },
  { title: 'QPACK', tagline: 'HPACK for out-of-order streams', body: <p>HPACK assumes headers arrive in order, which QUIC doesn’t guarantee across streams. QPACK sends dynamic-table updates on a separate stream so header compression can’t re-create head-of-line blocking.</p> },
  { title: 'How browsers find HTTP/3', tagline: 'Alt-Svc and DNS', body: <p>Either the first HTTP/2 response contains <code>Alt-Svc: h3=":443"</code>, or the DNS HTTPS record says <code>alpn="h3"</code>. Browsers often race QUIC against TCP and use whichever connects first.</p> },
  { title: 'When UDP is blocked', tagline: 'Automatic fallback', body: <p>Some company or college networks block UDP 443. Browsers then quietly fall back to HTTP/2 over TCP, which is why HTTP/3 could be rolled out safely.</p> },
];

const timeline = [
  { y: '1991', v: 'HTTP/0.9', d: 'A single line: GET /page. No headers, no status codes, HTML only. The connection closed after every response.' },
  { y: '1996', v: 'HTTP/1.0', d: 'Headers, status codes, content types (images!). Still one request per TCP connection by default.' },
  { y: '1997', v: 'HTTP/1.1', d: 'Persistent (keep-alive) connections, the mandatory Host header (many sites per IP), chunked transfer, caching controls. Refined many times; current spec RFC 9112 (2022).' },
  { y: '2015', v: 'HTTP/2', d: 'Binary framing, multiplexed streams, HPACK header compression. Grew out of Google’s SPDY experiment. RFC 7540, updated as RFC 9113.' },
  { y: '2022', v: 'HTTP/3', d: 'HTTP over QUIC (RFC 9000, 2021) instead of TCP. Grew out of Google’s gQUIC. RFC 9114. Now used for a large share of web traffic.' },
];

function Timeline() {
  const [sel, setSel] = useState(4);
  return (
    <div className="tl">
      <div className="tl-line">
        {timeline.map((t, i) => (
          <button key={t.v} className={`tl-node ${sel === i ? 'on' : ''}`} onClick={() => setSel(i)}>
            <span className="tl-dot" />
            <span className="tl-y mono">{t.y}</span>
            <span className="tl-v">{t.v}</span>
          </button>
        ))}
      </div>
      <p className="tl-d"><strong>{timeline[sel].v}:</strong> {timeline[sel].d}</p>
    </div>
  );
}

export const quiz = [
  { q: 'What problem does HTTP/2 multiplexing solve?', options: ['Packet loss in TCP', 'Waiting for one response before sending the next request on a connection', 'Lack of encryption', 'DNS lookups being slow'], answer: 1, why: 'Streams let many requests and responses share one connection at once. TCP-level loss problems remain.' },
  { q: 'One TCP packet is lost during an HTTP/2 page load. What happens?', options: ['Only the affected file waits', 'All streams on that connection wait until it is resent', 'The connection is closed', 'Nothing; HTTP/2 ignores lost packets'], answer: 1, why: 'TCP delivers one ordered byte stream, so it holds back everything behind the gap: TCP head-of-line blocking.' },
  { q: 'Why does HTTP/3 run over UDP instead of TCP?', options: ['UDP is encrypted', 'So QUIC can implement its own streams, handshake and recovery outside the OS kernel and past middleboxes', 'UDP guarantees delivery', 'TCP doesn’t support HTTPS'], answer: 1, why: 'UDP is a thin, universally allowed base. QUIC adds reliability, streams and TLS 1.3 itself.' },
  { q: 'How many round trips before the first request on a new HTTP/3 connection?', options: ['0', '1', '2', '3'], answer: 1, why: 'QUIC merges the transport and TLS handshakes into one round trip (0 for resumed connections with 0-RTT).' },
  { q: 'How does a browser learn that a site supports HTTP/3?', options: ['It tries every protocol', 'From the Alt-Svc response header or the DNS HTTPS record', 'From the certificate', 'HTTP/3 sites use a different URL scheme (h3://)'], answer: 1, why: 'Alt-Svc: h3=":443" or alpn="h3" in DNS. The URL stays https://.' },
  { q: 'What does HPACK do?', options: ['Encrypts headers', 'Compresses headers using static and dynamic tables shared by both ends', 'Packs many files into one', 'Prioritises streams'], answer: 1, why: 'Repeated headers become 1-byte table references instead of being re-sent in full with every request.' },
];

export default function Http() {
  return (
    <article>
      <LessonHeader
        num={4}
        title="HTTP/2 & HTTP/3"
        oneLiner="Same language as always (GET, POST, 200 OK, headers), but a much faster way of carrying it: many requests at once over one connection, and finally free of TCP’s traffic jams."
        builds={[{ id: 'tcp-udp', label: 'TCP vs UDP' }, { id: 'tls', label: 'TLS' }]}
      />

      <Section title="First, what HTTP says" intro={<p>HTTP is a simple request–response conversation. Click any part of these HTTP/1.1 messages. The <em>meaning</em> (methods, paths, headers, status codes) is identical in HTTP/2 and HTTP/3; only the way it travels changes.</p>}>
        <HttpAnatomy />
        <div style={{ marginTop: '1.25rem' }}>
          <Timeline />
        </div>
      </Section>

      <Section title="The problem: a modern page needs ~70 files" intro={
        <>
          <p>A typical web page today loads around 70 files: HTML, CSS, scripts, fonts, images. HTTP/1.1 can fetch only one file at a time per connection, so the browser opens about six connections and the rest wait in a queue. Every connection also costs its own handshakes.</p>
        </>
      }>
        <Analogy title="Like a single-lane toll booth" icon="🚗">
          <p><strong>HTTP/1.1</strong>: six toll booths, each serving one car at a time, with a gap between cars. <strong>HTTP/2</strong>: one wide booth where cars from every lane merge and pass together, but if one car breaks down, the whole booth stops (TCP). <strong>HTTP/3</strong>: same wide booth, but each lane has its own barrier, so a breakdown only stops that lane.</p>
        </Analogy>
      </Section>

      <Section title="Race: load the same page three ways" wide intro={
        <p>The same 10 files, the same bandwidth and the same 200 ms round trip. Press <strong>Load the page</strong>. Then switch to <strong>1 lost packet</strong> and watch the red “stuck” sections: in HTTP/2 they appear on every file at once; in HTTP/3, only on one.</p>
      }>
        <MultiplexSim />
        <Callout kind="ask" title="What to notice">
          <ul className="keypoints">
            <li>HTTP/1.1 spends a lot of time in grey (queued) and white (waiting a round trip for each new request), and it opens 5 extra connections, each with its own handshake.</li>
            <li>The “on the wire” strip for HTTP/2 and HTTP/3 shows colours mixed together: that’s multiplexing.</li>
            <li>With packet loss, HTTP/2 stalls <strong>every</strong> file at once, while HTTP/1.1’s separate connections only stall the one file on the unlucky connection. On very lossy links (busy mobile networks) that can make HTTP/2 no better than HTTP/1.1. HTTP/3 gets the best of both: one connection, but only the affected stream waits.</li>
          </ul>
        </Callout>
      </Section>

      <Section title="Step through each version" intro={<p>Same three files, three protocols.</p>}>
        <SequencePlayer lanes={lanes} scenarios={[h1, h2, h3]} accent={R} />
      </Section>

      <Section title="Round trips cost real time" intro={<p>Handshakes happen before any data moves. The further away the server, the more each round trip costs. Pick a distance:</p>}>
        <RttCompare />
      </Section>

      <Section title="HTTP/2 under the hood: binary frames" intro={<p>Everything in HTTP/2 travels in frames with this 9-byte header. Click the fields. The stream identifier is the key to multiplexing.</p>}>
        <HeaderDiagram title="HTTP/2 frame header" totalBytes="9 bytes + payload" rows={h2Frame} accent={R} ruler={false} />
        <div style={{ marginTop: '1rem' }}>
          <ConceptGrid items={frames} accent={R} columns="170px" />
        </div>
      </Section>

      <Section title="Header compression (HPACK)" intro={<p>Browsers send nearly the same headers with every request, and cookies and user-agent strings are long. HPACK keeps a shared table on both ends, so repeats shrink to a single byte.</p>}>
        <HpackDemo />
      </Section>

      <Section title="HTTP/3 and QUIC" intro={<p>QUIC rebuilds what TCP and TLS do, together, on top of UDP. Click through the key ideas.</p>}>
        <ConceptGrid items={quic} accent={R} />
      </Section>

      <Section title="Switching networks without dropping the connection" intro={<p>Your phone walks out of the café’s Wi-Fi onto mobile data. Its IP address changes. Watch what happens to an ongoing download.</p>}>
        <ConnectionMigration />
      </Section>

      <Section title="Side by side">
        <CompareTable
          columns={['', 'HTTP/1.1', 'HTTP/2', 'HTTP/3']}
          colors={[null, 'var(--ink-2)', 'var(--tcp)', R]}
          rows={[
            ['Wire format', 'Text', 'Binary frames', 'Binary frames (on QUIC streams)'],
            ['Transport', 'TCP', 'TCP', 'QUIC over UDP'],
            ['Requests in parallel per connection', '1 (≈6 connections per site)', 'Many (streams)', 'Many (streams)'],
            ['Header compression', 'None', 'HPACK', 'QPACK'],
            ['Head-of-line blocking', 'At HTTP level and TCP level', 'At TCP level (on packet loss)', 'None across streams'],
            ['Round trips before first request', '2 (TCP + TLS 1.3), 3 with TLS 1.2', 'Same as HTTP/1.1', '1, or 0 on return visits'],
            ['Encryption', 'Optional', 'Effectively required (browsers)', 'Always (built in)'],
            ['Survives IP change', 'No', 'No', 'Yes (connection migration)'],
          ]}
        />
      </Section>

      <Section title="See which version a site uses">
        <div className="two-col">
          <Terminal
            command="curl -sI --http2 https://www.google.com"
            output={`HTTP/2 200
content-type: text/html; charset=ISO-8859-1
date: Mon, 16 Nov 2026 06:10:00 GMT
server: gws
alt-svc: h3=":443"; ma=2592000`}
            note="Notice lowercase header names (an HTTP/2 rule) and the alt-svc header advertising HTTP/3. (Sample output; values change.)"
          />
          <Terminal
            command="curl -sI --http3 https://www.cloudflare.com"
            output={`HTTP/3 200
date: Mon, 16 Nov 2026 06:10:02 GMT
content-type: text/html; charset=utf-8
server: cloudflare
alt-svc: h3=":443"; ma=86400`}
            note="Needs a curl built with HTTP/3 support (check curl -V for “HTTP3”). Easier: in Chrome DevTools → Network, right-click a column header and enable “Protocol” to see h2 / h3 per request."
          />
        </div>
      </Section>

      <Section title="Myths to bust">
        <MythList
          items={[
            { myth: 'HTTP/2 is always faster than HTTP/1.1.', truth: 'Usually, yes. But each lost packet stalls every HTTP/2 stream at once, while HTTP/1.1’s six connections only stall one file each. On very lossy links HTTP/1.1 can match or beat HTTP/2. Compare how much red each one shows in the race. HTTP/3 fixes this.' },
            { myth: 'HTTP/3 uses UDP, so pages might arrive broken.', truth: 'QUIC adds its own acknowledgements, retransmission, ordering (per stream) and congestion control. Pages arrive exactly as reliably as over TCP.' },
            { myth: 'To use HTTP/2 or HTTP/3 I must rewrite my website or API.', truth: 'Methods, URLs, headers and status codes are unchanged. Usually you just enable it on your web server, load balancer or CDN.' },
            { myth: 'Server push is HTTP/2’s best feature.', truth: 'It rarely helped (servers pushed files browsers already had), and Chrome removed it in 2022. Use 103 Early Hints or preload instead.' },
          ]}
        />
      </Section>

      <Section title="Quick quiz">
        <Quiz questions={quiz} accent={R} />
      </Section>
    </article>
  );
}
