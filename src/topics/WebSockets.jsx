import { Laptop, Server } from 'lucide-react';
import SequencePlayer from '../components/SequencePlayer.jsx';
import HeaderDiagram from '../components/HeaderDiagram.jsx';
import ConceptGrid from '../components/ConceptGrid.jsx';
import Quiz from '../components/Quiz.jsx';
import { LessonHeader, Section, Analogy, Callout, CompareTable, MythList, Code } from '../components/ui.jsx';
import ScenarioGame from '../sims/ScenarioGame.jsx';
import { RealtimeCompare, AcceptCalc, FrameBuilder, ChatSim } from '../sims/WsSims.jsx';

const T = 'var(--ws)';
const lanes = [
  { id: 'c', label: 'Browser', sub: 'JavaScript app', icon: Laptop },
  { id: 's', label: 'Server', sub: 'chat.example', icon: Server },
];

const life = {
  id: 'life',
  name: 'Life of a WebSocket',
  intro: <p>A WebSocket begins as an ordinary HTTP request that asks to <strong>upgrade</strong>. If the server agrees, the same TCP (+TLS) connection switches protocols and stays open for messages in both directions.</p>,
  steps: [
    { from: 'c', to: 'c', label: "new WebSocket('wss://…')", states: { c: 'CONNECTING' }, title: 'JavaScript asks for a socket', text: <p><code>wss://</code> means WebSocket over TLS (port 443); <code>ws://</code> is unencrypted (port 80). Always use wss in real apps.</p> },
    { from: 'c', to: 's', label: 'TCP + TLS setup', color: 'var(--tcp)', title: 'Normal connection setup', text: <p>The same TCP handshake and TLS handshake as any HTTPS request (Lessons 1 and 3).</p> },
    { from: 'c', to: 's', label: 'GET /ws (Upgrade)', color: T, title: 'The upgrade request', text: <p>A real HTTP/1.1 GET, plus a few special headers. Cookies are sent too, which is how most apps authenticate a WebSocket.</p>, fields: [['Request line', 'GET /ws HTTP/1.1'], ['Host', 'chat.example'], ['Upgrade', 'websocket'], ['Connection', 'Upgrade'], ['Sec-WebSocket-Key', 'dGhlIHNhbXBsZSBub25jZQ=='], ['Sec-WebSocket-Version', '13'], ['Origin', 'https://chat.example']] },
    { from: 's', to: 'c', label: '101 Switching Protocols', color: T, states: { c: 'OPEN', s: 'OPEN' }, title: '“OK, let’s switch”', text: <p>Status 101 and an <code>Sec-WebSocket-Accept</code> value computed from the key (try the calculator below). From this moment the connection carries WebSocket frames, not HTTP. In JavaScript, <code>onopen</code> fires.</p>, fields: [['Status', 'HTTP/1.1 101 Switching Protocols'], ['Upgrade', 'websocket'], ['Connection', 'Upgrade'], ['Sec-WebSocket-Accept', 's3pPLMBiTxaQ9kYGzzhZRbK+xOo=']] },
    { from: 'c', to: 's', label: 'text frame (masked)', color: T, title: 'Browser sends a message', text: <p><code>ws.send("hi everyone")</code> becomes a frame with just 6 bytes of overhead. Browser-to-server frames are always masked.</p>, fields: [['FIN, opcode', '1, 0x1 (text)'], ['MASK, length', '1, 11'], ['Masking key', '37 fa 21 3d'], ['Payload', '"hi everyone" (XOR-masked)']] },
    { from: 's', to: 'c', label: 'text frame', color: T, title: 'Server replies', text: <p>Server-to-browser frames aren’t masked: 2 bytes of overhead for short messages. <code>onmessage</code> fires.</p> },
    { from: 's', to: 'c', label: 'text frame (push)', color: T, title: 'The server talks first!', text: <p>“Meera joined the room.” No request was needed. This is the whole point: the server can send whenever it wants.</p> },
    { from: 's', to: 'c', label: 'ping', color: 'var(--ink-2)', title: 'Heartbeat', text: <p>Servers ping idle connections so that NAT routers and proxies don’t silently drop them, and to detect dead clients.</p> },
    { from: 'c', to: 's', label: 'pong', color: 'var(--ink-2)', title: 'Browsers answer pings automatically', text: <p>Your JavaScript never sees ping/pong; the browser handles them.</p> },
    { from: 'c', to: 's', label: 'close (1000)', color: T, states: { c: 'CLOSING' }, title: 'Closing handshake', text: <p><code>ws.close()</code> sends a close frame with a status code. 1000 = normal closure, 1001 = going away (tab closed).</p> },
    { from: 's', to: 'c', label: 'close (1000)', color: T, states: { c: 'CLOSED', s: 'CLOSED' }, title: 'Server echoes the close', text: <p>Both sides agreed. <code>onclose</code> fires with <code>code: 1000, wasClean: true</code>.</p> },
    { from: 's', to: 'c', label: 'TCP FIN', color: 'var(--tcp)', title: 'TCP connection closes', text: <p>The usual TCP goodbye from Lesson 1. If the connection had simply died (Wi-Fi lost), the browser would report code 1006 (abnormal closure) instead.</p> },
  ],
};

const frameHeader = [
  [
    { name: 'FIN', short: 'FIN', bits: 1, desc: '1 = this is the final fragment of the message. Large messages can be split into several frames (fragments).' },
    { name: 'RSV1', short: 'R1', bits: 1, desc: 'Reserved for extensions. Set when permessage-deflate compression is used.' },
    { name: 'RSV2', short: 'R2', bits: 1, desc: 'Reserved, normally 0.' },
    { name: 'RSV3', short: 'R3', bits: 1, desc: 'Reserved, normally 0.' },
    { name: 'Opcode', bits: 4, desc: 'Frame type: 0x0 continuation, 0x1 text (UTF-8), 0x2 binary, 0x8 close, 0x9 ping, 0xA pong.', example: '0x1' },
    { name: 'MASK', short: 'M', bits: 1, desc: '1 if the payload is masked. Must be 1 for every frame from browser to server, and 0 from server to browser.' },
    { name: 'Payload len', bits: 7, desc: '0–125: the actual length. 126: length is in the next 16 bits. 127: length is in the next 64 bits.', example: '11' },
    { name: 'Extended payload length', bits: 16, desc: 'Only present when Payload len is 126 (16 bits) or 127 (64 bits).' },
  ],
  [{ name: 'Masking key (if MASK = 1)', bits: 32, desc: '4 random bytes. Payload byte i is XORed with key[i mod 4]. It stops attackers from crafting bytes that a broken proxy might interpret as an HTTP request (cache-poisoning). It is not encryption; that’s TLS’s job.', example: '37 fa 21 3d' }],
  [{ name: 'Payload data', bits: 32, variable: true, desc: 'Your message: UTF-8 text or binary.' }],
];

const concepts = [
  { title: 'ws:// vs wss://', tagline: 'Plain vs TLS', body: <p><code>wss://</code> runs the WebSocket through TLS on port 443. Besides privacy, it works far better through company proxies and firewalls, which often break unencrypted upgrades.</p> },
  { title: 'Heartbeats', tagline: 'Keep idle connections alive', body: <p>Routers, NATs and load balancers close connections that look idle (often after 30–120 seconds). Sending a ping every 20–30 seconds keeps the path open and detects dead peers quickly.</p> },
  { title: 'Reconnection & backoff', tagline: 'Networks will drop', body: <p>Phones change networks, laptops sleep. Always reconnect automatically, waiting longer after each failure (1 s, 2 s, 4 s… plus some randomness) so a server restart isn’t flooded by thousands of clients reconnecting at the same instant. After reconnecting, fetch whatever was missed.</p> },
  { title: 'Close codes', tagline: 'Why it ended', body: <ul><li><code>1000</code> normal closure</li><li><code>1001</code> going away (page closed, server restarting)</li><li><code>1006</code> abnormal: no close frame (network died)</li><li><code>1008</code> policy violation</li><li><code>1011</code> server error</li></ul> },
  { title: 'Subprotocols', tagline: 'Agree on a message format', body: <p>WebSocket only moves messages; it doesn’t say what’s inside. The <code>Sec-WebSocket-Protocol</code> header can negotiate a format like <code>graphql-transport-ws</code> or <code>mqtt</code>.</p> },
  { title: 'Compression', tagline: 'permessage-deflate', body: <p>An extension negotiated in the handshake that compresses each message. Great for chatty JSON, but it costs CPU and memory per connection.</p> },
  { title: 'Scaling', tagline: 'Thousands of open sockets', body: <p>Each client holds a long-lived connection to one server. With many servers you need a shared message bus (Redis pub/sub, Kafka, NATS) so a message received on server A reaches users connected to server B. Load balancers must support long-lived connections.</p> },
  { title: 'Security', tagline: 'Check Origin, authenticate', body: <p>Browsers send cookies with the upgrade request, so a malicious site could open a socket to your server as the user (Cross-Site WebSocket Hijacking). Always check the <code>Origin</code> header and authenticate the user, and validate every incoming message.</p> },
  { title: 'Backpressure', tagline: 'Don’t send faster than the network', body: <p><code>ws.bufferedAmount</code> tells you how many bytes are queued but not yet sent. If it keeps growing, slow down; otherwise memory grows without limit.</p> },
  { title: 'Over HTTP/2 and HTTP/3', tagline: 'Sharing one connection', body: <p>Newer standards (RFC 8441 for HTTP/2, RFC 9220 for HTTP/3) let a WebSocket run as one stream inside an existing connection, using an “extended CONNECT” request instead of the HTTP/1.1 Upgrade.</p> },
  { title: 'Socket.IO is not WebSocket', tagline: 'A library on top', body: <p>Socket.IO adds rooms, automatic reconnection and fallbacks, but uses its own protocol on top of WebSocket. A plain WebSocket client can’t talk to a Socket.IO server, and vice versa.</p> },
  { title: 'WebTransport', tagline: 'The next step', body: <p>A newer browser API built on HTTP/3 and QUIC: many independent streams plus unreliable datagrams (UDP-like), useful for games and live media. Browser support is still growing.</p> },
];

const which = [
  { text: 'A news site showing a live cricket score that updates every few seconds (readers never send anything).', answer: 'sse', why: 'One-way, server to browser. Server-Sent Events are simpler than WebSockets, work over normal HTTP (including HTTP/2 multiplexing) and reconnect automatically.' },
  { text: 'A shared whiteboard where everyone draws at the same time.', answer: 'ws', why: 'Constant, low-latency messages in both directions: the classic WebSocket use case.' },
  { text: 'Checking every 10 minutes whether a long report has finished generating.', answer: 'poll', why: 'Rare updates where a little delay doesn’t matter. A simple poll is the least complex option, with no long-lived connections to manage.' },
  { text: 'A group chat app.', answer: 'ws', why: 'Users send and receive all the time, so you want a two-way channel.' },
  { text: 'Streaming an AI chatbot’s answer word by word as it’s generated.', answer: 'sse', why: 'The question is sent once with a normal POST, and the answer streams back one way. Most AI APIs stream responses using Server-Sent Events.' },
  { text: 'A live multiplayer quiz: the server pushes questions, players tap answers and see the leaderboard instantly.', answer: 'ws', why: 'Both directions, with instant fan-out of results to everyone.' },
];

export const quiz = [
  { q: 'How does a WebSocket connection start?', options: ['With a special UDP packet', 'As an HTTP GET request with Upgrade: websocket, answered by 101 Switching Protocols', 'With a DNS lookup of type WS', 'By opening port 8080'], answer: 1, why: 'It reuses HTTP for the handshake, so it works through the same ports, proxies and TLS as normal web traffic.' },
  { q: 'Which transport protocol does a standard WebSocket run on?', options: ['UDP', 'TCP', 'QUIC only', 'ICMP'], answer: 1, why: 'Classic WebSockets run over TCP (via HTTP/1.1 upgrade). Messages are reliable and ordered.' },
  { q: 'Why must browser-to-server frames be masked?', options: ['To encrypt them', 'To compress them', 'To stop crafted bytes from confusing broken proxies or caches', 'To identify the user'], answer: 2, why: 'Masking defends intermediaries against cache-poisoning tricks. Encryption is TLS’s job (wss://).' },
  { q: 'A dashboard only needs the server to push updates one way. What’s the simplest good choice?', options: ['Short polling every 100 ms', 'Server-Sent Events', 'Raw TCP sockets from JavaScript', 'DNS TXT records'], answer: 1, why: 'SSE is designed exactly for one-way server push over HTTP, with built-in reconnection.' },
  { q: 'Your WebSocket closes with code 1006. What most likely happened?', options: ['The user clicked logout', 'The connection dropped without a proper close frame (e.g. network lost)', 'The message was too long', 'The server sent 101'], answer: 1, why: '1006 means abnormal closure: no close handshake happened. Reconnect with backoff.' },
  { q: 'Compared with long polling, what does a WebSocket save on every message?', options: ['The TCP handshake and the full HTTP headers', 'The TLS certificate check', 'The DNS lookup', 'Nothing'], answer: 0, why: 'After one upgrade, each message is a frame with 2–14 bytes of framing instead of a whole new request with hundreds of bytes of headers.' },
];

export default function WebSockets() {
  return (
    <article>
      <LessonHeader
        num={5}
        title="WebSockets"
        oneLiner="HTTP is a strict question-and-answer game: the server can never speak first. A WebSocket turns one connection into an always-open, two-way phone line."
        builds={[{ id: 'tcp-udp', label: 'TCP' }, { id: 'tls', label: 'TLS' }, { id: 'http', label: 'HTTP' }]}
      />

      <Section title="The problem: the server can’t speak first" intro={
        <>
          <p>Chat apps, live scores, multiplayer games, stock tickers, notifications and collaborative editors all need the server to tell the browser that something happened, the moment it happens. Plain HTTP can’t do that: the browser must ask first.</p>
        </>
      }>
        <div className="two-col">
          <Analogy title="Polling is like a child in the back seat" icon="🚙">
            <p>“Are we there yet? … Are we there yet?” Most answers are “no”, each question costs effort, and you only learn the news at your next question.</p>
          </Analogy>
          <Analogy title="A WebSocket is an open phone line" icon="📞">
            <p>Call once, keep the line open, and either side can speak whenever there’s something to say. Silence costs almost nothing.</p>
          </Analogy>
        </div>
      </Section>

      <Section title="Four ways to get live updates" wide intro={
        <p>Orange dots are things happening on the server (new chat messages); green squares are when the user actually sees them. The browser also sends a few messages of its own. Start the clock and compare the <strong>delay</strong>, the <strong>number of HTTP requests</strong> and the <strong>overhead</strong>.</p>
      }>
        <RealtimeCompare />
        <Callout kind="ask" title="What to notice">
          <ul className="keypoints">
            <li><strong>Short polling</strong> wastes most requests (dashed = nothing new), and still adds up to a whole interval of delay.</li>
            <li><strong>Long polling</strong> answers quickly because the server holds each request open (the orange shading) until there’s news, but every message still costs a full HTTP request.</li>
            <li><strong>SSE</strong> is a single response that never ends, but it only goes one way: the browser’s own messages still need separate requests.</li>
            <li><strong>WebSocket</strong>: one handshake, then tiny frames in both directions.</li>
          </ul>
        </Callout>
      </Section>

      <Section title="Step through a WebSocket’s life" intro={<p>From <code>new WebSocket()</code> to close.</p>}>
        <SequencePlayer lanes={lanes} scenarios={[life]} accent={T} />
      </Section>

      <Section title="Compute the handshake answer yourself" intro={<p>The server proves it understands WebSockets by transforming the browser’s random key. This calculator runs the real algorithm (SHA-1 + base64).</p>}>
        <AcceptCalc />
      </Section>

      <Section title="Inside a frame" intro={<p>After the upgrade, everything travels as frames. First the layout (click the fields), then build real frames and see their bytes.</p>}>
        <div className="stack">
          <HeaderDiagram title="WebSocket frame" totalBytes="2–14 bytes of header" rows={frameHeader} accent={T} />
          <FrameBuilder />
        </div>
      </Section>

      <Section title="A live group chat" wide intro={
        <p>Type as Aarav, Meera or Sam. Each message goes to the server, which <strong>broadcasts</strong> it to everyone connected (fan-out). Press <strong>Drop</strong> to cut someone’s network and watch automatic reconnection with backoff, and notice they miss messages sent while they were offline.</p>
      }>
        <ChatSim />
      </Section>

      <Section title="The code is short" intro={<p>The browser API is built in. The server below uses Node.js and the popular <code>ws</code> package (not included in this project; it’s here for reference).</p>}>
        <div className="two-col">
          <Code title="Browser (JavaScript)">{`const ws = new WebSocket('wss://chat.example/ws');

ws.addEventListener('open', () => {
  ws.send(JSON.stringify({ type: 'join', room: 'cn-lab' }));
});

ws.addEventListener('message', (event) => {
  const msg = JSON.parse(event.data);
  console.log('New message:', msg);
});

ws.addEventListener('close', (event) => {
  console.log('Closed with code', event.code);
  // reconnect with backoff: 1s, 2s, 4s…
});`}</Code>
          <Code title="Server (Node.js, npm i ws)">{`import { WebSocketServer } from 'ws';

const wss = new WebSocketServer({ port: 8080 });

wss.on('connection', (socket, request) => {
  console.log('Connected:', request.socket.remoteAddress);

  socket.on('message', (data) => {
    // fan-out: send to everyone who is connected
    for (const client of wss.clients) {
      if (client.readyState === 1) client.send(data.toString());
    }
  });
});`}</Code>
        </div>
      </Section>

      <Section title="Concepts to click through">
        <ConceptGrid items={concepts} accent={T} />
      </Section>

      <Section title="Side by side">
        <CompareTable
          columns={['', 'Short polling', 'Long polling', 'Server-Sent Events', 'WebSocket']}
          colors={[null, 'var(--ink-2)', 'var(--udp)', 'var(--http)', T]}
          rows={[
            ['Direction', 'Client asks', 'Client asks, server answers late', 'Server → client only', 'Both ways'],
            ['Delay for news', 'Up to one poll interval', 'Low', 'Low', 'Lowest'],
            ['Overhead per message', 'Full HTTP request + response, even when empty', 'Full HTTP request + response', 'A few bytes', '2–14 bytes'],
            ['Connections', 'Many short ones', 'One held at a time, re-opened constantly', 'One long response', 'One long-lived connection'],
            ['Reconnects automatically', 'n/a', 'You write it', 'Yes, built in', 'You write it'],
            ['Best for', 'Rare updates, simplest setup', 'Legacy fallback', 'Feeds, notifications, AI text streaming', 'Chat, games, collaboration, trading'],
          ]}
        />
      </Section>

      <Section title="Which would you use?">
        <ScenarioGame items={which} options={[{ value: 'poll', label: 'Polling', color: 'var(--ink-2)' }, { value: 'sse', label: 'SSE', color: 'var(--http)' }, { value: 'ws', label: 'WebSocket', color: T }]} title="Pick the technique" />
      </Section>

      <Section title="Myths to bust">
        <MythList
          items={[
            { myth: 'WebSockets use UDP because they are “real-time”.', truth: 'Standard WebSockets run over TCP (inside TLS for wss://). Messages are reliable and ordered. For UDP-like unreliable delivery in browsers, look at WebRTC data channels or WebTransport.' },
            { myth: 'Socket.IO and WebSockets are the same thing.', truth: 'Socket.IO is a library with its own protocol on top of WebSocket (with fallbacks). Its clients and servers only talk to each other.' },
            { myth: 'Once a WebSocket is open it stays open forever.', truth: 'Proxies, NATs, mobile networks and server deploys all drop connections. Real apps need heartbeats, reconnection with backoff, and a way to catch up on missed messages.' },
            { myth: 'WebSockets replace HTTP APIs.', truth: 'They complement them. Use normal HTTP for loading pages, uploads and request-response APIs (cacheable, simple), and WebSockets only for genuinely live, two-way data.' },
          ]}
        />
      </Section>

      <Section title="Quick quiz">
        <Quiz questions={quiz} accent={T} />
      </Section>
    </article>
  );
}
