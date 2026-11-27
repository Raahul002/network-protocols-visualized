import { Laptop, Server } from 'lucide-react';
import SequencePlayer from '../components/SequencePlayer.jsx';
import HeaderDiagram from '../components/HeaderDiagram.jsx';
import ConceptGrid from '../components/ConceptGrid.jsx';
import Quiz from '../components/Quiz.jsx';
import Terminal from '../components/Terminal.jsx';
import { LessonHeader, Section, Analogy, Callout, CompareTable, MythList } from '../components/ui.jsx';
import PacketRace from '../sims/PacketRace.jsx';
import CongestionChart from '../sims/CongestionChart.jsx';
import ScenarioGame from '../sims/ScenarioGame.jsx';

const lanes = [
  { id: 'c', label: 'Client', sub: 'port 52144', icon: Laptop, state: 'CLOSED' },
  { id: 's', label: 'Server', sub: 'port 443', icon: Server, state: 'LISTEN' },
];

const scenarios = [
  {
    id: 'open',
    name: 'Open: 3-way handshake',
    intro: <p>Before any data flows, TCP makes both sides agree on <strong>starting sequence numbers</strong>. Watch the state labels under each machine change.</p>,
    steps: [
      { from: 'c', to: 'c', label: 'connect()', title: 'The app asks the OS for a connection', text: <p>The browser calls <code>connect()</code>. The operating system picks a random <strong>Initial Sequence Number</strong> (ISN). Random, so attackers can’t guess it and old packets from a previous connection can’t be confused for new ones.</p> },
      { from: 'c', to: 's', label: 'SYN seq=1000', color: 'var(--tcp)', states: { c: 'SYN_SENT' }, title: 'SYN: “I want to talk. My numbers start at 1000.”', text: <p>SYN = synchronise. The packet carries no data, just the SYN flag and the client’s ISN.</p>, fields: [['Flags', 'SYN'], ['Seq', '1000'], ['Window', '64240 bytes'], ['Options', 'MSS 1460, SACK permitted, window scale']] },
      { from: 's', to: 'c', label: 'SYN-ACK seq=5000 ack=1001', color: 'var(--tcp)', states: { s: 'SYN_RECEIVED' }, title: 'SYN-ACK: “Got your 1000. Mine start at 5000.”', text: <p>The server acknowledges by saying <code>ack=1001</code>: the <em>next</em> number it expects. A SYN counts as one sequence number even though it has no data.</p>, fields: [['Flags', 'SYN, ACK'], ['Seq', '5000'], ['Ack', '1001']] },
      { from: 'c', to: 's', label: 'ACK ack=5001', color: 'var(--tcp)', states: { c: 'ESTABLISHED', s: 'ESTABLISHED' }, title: 'ACK: “Got your 5000.” Connection established', text: <p>Both sides now know each other’s starting numbers. The client can even put data in this same packet. This whole setup cost <strong>one round trip</strong> (RTT) before any useful data.</p>, fields: [['Flags', 'ACK'], ['Seq', '1001'], ['Ack', '5001']] },
    ],
    outro: <p>Three messages, one round trip. On a 200 ms link (India ↔ USA), that is 200 ms before the first byte of real data, and TLS adds more on top. This cost is what HTTP/3 attacks.</p>,
  },
  {
    id: 'data',
    name: 'Send data, recover a loss',
    intro: <p>TCP numbers every <strong>byte</strong>, not every packet. An ACK number means “I have everything before this byte; send this one next”.</p>,
    steps: [
      { from: 'c', to: 's', label: 'seq=1001 len=100', color: 'var(--tcp)', title: 'Client sends 100 bytes', text: <p>The request bytes are numbered 1001–1100.</p>, fields: [['Seq', '1001'], ['Data', '100 bytes: GET /index.html…']], states: { c: 'ESTABLISHED', s: 'ESTABLISHED' } },
      { from: 's', to: 'c', label: 'ACK 1101', color: 'var(--tcp)', title: '“Got up to 1100. Send 1101 next.”', text: <p>A <strong>cumulative</strong> acknowledgement: one number confirms everything before it.</p> },
      { from: 's', to: 'c', label: 'seq=5001 len=1460', color: 'var(--tcp)', title: 'Server sends the response in segments', text: <p>Big responses are cut into segments that fit one packet (MSS ≈ 1460 bytes on Ethernet). TCP doesn’t wait for an ACK after each one: it keeps up to a <strong>window</strong> of data in flight.</p> },
      { from: 's', to: 'c', label: 'seq=6461 len=1460', color: 'var(--tcp)', lost: true, title: 'This segment is lost', text: <p>A busy router somewhere dropped it. The server doesn’t know yet.</p> },
      { from: 's', to: 'c', label: 'seq=7921 len=1460', color: 'var(--tcp)', title: 'The next segment arrives fine', text: <p>The client now has bytes 5001–6460 and 7921–9380, but a hole in between. TCP will <strong>not</strong> hand 7921+ to the app until the hole is filled. That’s the price of in-order delivery, called <em>head-of-line blocking</em>.</p> },
      { from: 'c', to: 's', label: 'ACK 6461, SACK 7921-9381', color: 'var(--tcp)', title: '“Still need 6461. (I already have 7921–9380.)”', text: <p>The ACK number stays stuck at 6461. Modern TCP adds <strong>SACK</strong> (selective acknowledgement) so the sender knows exactly which piece is missing. Repeated identical ACKs (duplicate ACKs) are the signal for <em>fast retransmit</em>.</p> },
      { from: 's', to: 'c', label: 'resend seq=6461', color: 'var(--warn)', title: 'Fast retransmit of only the missing piece', text: <p>The sender doesn’t wait for a long timeout, and it doesn’t resend everything. It also halves its sending rate, assuming the loss means the network is congested (see the chart below).</p> },
      { from: 'c', to: 's', label: 'ACK 9381', color: 'var(--tcp)', title: 'Hole filled: ACK jumps forward', text: <p>Bytes 5001–9380 are complete and delivered to the app in order. One ACK confirms all of them.</p> },
    ],
    outro: <p>Notice the app saw a delay (waiting for the hole to fill) but never saw missing or reordered data. That is TCP’s promise: <strong>a reliable, ordered stream of bytes</strong>.</p>,
  },
  {
    id: 'close',
    name: 'Close: 4-way goodbye',
    intro: <p>Each direction of a TCP connection closes separately, so closing takes four messages (sometimes three when the middle two are combined).</p>,
    steps: [
      { from: 'c', to: 's', label: 'FIN', color: 'var(--tcp)', states: { c: 'FIN_WAIT_1', s: 'ESTABLISHED' }, title: '“I’m done sending.”', text: <p>FIN = finish. The client can still <em>receive</em> data; it just won’t send any more.</p> },
      { from: 's', to: 'c', label: 'ACK', color: 'var(--tcp)', states: { c: 'FIN_WAIT_2', s: 'CLOSE_WAIT' }, title: '“Noted.”', text: <p>The server acknowledges, but it may still have data left to send (a half-closed connection).</p> },
      { from: 's', to: 's', label: 'app calls close()', title: 'Server finishes up', text: <p>When the server application has nothing more to send, it closes its side too.</p> },
      { from: 's', to: 'c', label: 'FIN', color: 'var(--tcp)', states: { s: 'LAST_ACK' }, title: '“I’m done too.”', text: <p>Now the second direction is closing.</p> },
      { from: 'c', to: 's', label: 'ACK', color: 'var(--tcp)', states: { c: 'TIME_WAIT', s: 'CLOSED' }, title: 'Final ACK', text: <p>The server can forget the connection immediately.</p> },
      { from: 'c', to: 'c', label: 'wait 2 × MSL', states: { c: 'CLOSED' }, title: 'TIME_WAIT', text: <p>The client waits (often 60 seconds on Linux) in case its last ACK was lost and the server resends its FIN, and so stray old packets die out before the same port pair is reused.</p> },
    ],
  },
  {
    id: 'udp',
    name: 'UDP: just send it',
    intro: <p>UDP has no handshake, no connection, no acknowledgements and no states. Here is a DNS lookup over UDP.</p>,
    steps: [
      { from: 'c', to: 's', label: 'datagram: query', color: 'var(--udp)', title: 'One packet out', text: <p>The very first packet already carries the real data. Zero round trips of setup.</p>, fields: [['UDP header', '8 bytes: ports, length, checksum'], ['Payload', 'DNS question for example.com']] },
      { from: 's', to: 'c', label: 'datagram: answer', color: 'var(--udp)', title: 'One packet back', text: <p>Done. Neither side keeps any connection state, which is why one DNS server can answer huge numbers of clients.</p> },
      { from: 'c', to: 's', label: 'datagram: query 2', color: 'var(--udp)', lost: true, title: 'What if it’s lost?', text: <p>UDP won’t notice or retry. The <em>application</em> has to: a DNS client simply asks again after a short timeout (or tries another server).</p> },
      { from: 'c', to: 'c', label: 'timeout → ask again', title: 'Reliability is the app’s job', text: <p>With UDP, the app decides how much reliability it needs: none (live video), a simple retry (DNS), or a full reliable protocol built on top (QUIC).</p> },
    ],
  },
];

const tcpHeader = [
  [
    { name: 'Source port', bits: 16, desc: 'Which program on the sending machine. Clients usually get a random high “ephemeral” port.', example: '52144' },
    { name: 'Destination port', bits: 16, desc: 'Which program on the receiving machine: 443 for HTTPS, 80 for HTTP, 22 for SSH.', example: '443' },
  ],
  [{ name: 'Sequence number', bits: 32, desc: 'The number of the first byte of data in this segment. TCP numbers bytes, not packets, so the receiver can put everything back in order and spot gaps.', example: '6461' }],
  [{ name: 'Acknowledgment number', bits: 32, desc: 'If the ACK flag is set: the next byte the sender of this segment expects to receive. “I have everything before this.”', example: '9381' }],
  [
    { name: 'Data offset', short: 'Off', bits: 4, desc: 'Header length in 32-bit words (5 to 15, i.e. 20 to 60 bytes), because the options field can vary in size.', example: '5 → 20-byte header' },
    { name: 'Reserved', short: 'Rsv', bits: 4, desc: 'Reserved for future use; must be zero.' },
    { name: 'CWR flag', short: 'CWR', bits: 1, desc: 'Congestion Window Reduced: the sender has slowed down in response to an ECN signal.' },
    { name: 'ECE flag', short: 'ECE', bits: 1, desc: 'ECN-Echo: tells the sender a router marked packets as experiencing congestion (Explicit Congestion Notification), so it can slow down without any packet being dropped.' },
    { name: 'URG flag', short: 'URG', bits: 1, desc: 'Urgent pointer is valid. Rarely used today.' },
    { name: 'ACK flag', short: 'ACK', bits: 1, desc: 'The acknowledgment number is valid. Set on almost every packet after the first SYN.' },
    { name: 'PSH flag', short: 'PSH', bits: 1, desc: 'Push: deliver this data to the application right away instead of buffering it.' },
    { name: 'RST flag', short: 'RST', bits: 1, desc: 'Reset: abort the connection immediately. You see this when connecting to a closed port (“connection refused”).' },
    { name: 'SYN flag', short: 'SYN', bits: 1, desc: 'Synchronise sequence numbers. Only set on the first two packets of the handshake.' },
    { name: 'FIN flag', short: 'FIN', bits: 1, desc: 'Finish: this side has no more data to send.' },
    { name: 'Window size', bits: 16, desc: 'Flow control: how many more bytes the receiver can accept right now (its free buffer space). A slow receiver shrinks this to slow the sender down. Can be scaled up with the window-scale option.', example: '64240' },
  ],
  [
    { name: 'Checksum', bits: 16, desc: 'Detects corruption of the header and data in transit. A bad checksum means the segment is silently dropped (and later resent).', example: '0x8a3c' },
    { name: 'Urgent pointer', bits: 16, desc: 'Points to urgent data when URG is set. Almost never used.' },
  ],
  [{ name: 'Options', bits: 32, variable: true, desc: 'Optional extras (0–40 bytes): Maximum Segment Size, Window Scale, SACK, Timestamps. Mostly negotiated during the handshake.', example: 'MSS=1460, SACK_PERM, WS=7' }],
];

const udpHeader = [
  [
    { name: 'Source port', bits: 16, desc: 'Sending program’s port. Optional in IPv4 (can be zero if no reply is expected).', example: '51515' },
    { name: 'Destination port', bits: 16, desc: 'Receiving program’s port, e.g. 53 for DNS, 443 for QUIC/HTTP/3, 123 for NTP time sync.', example: '53' },
  ],
  [
    { name: 'Length', bits: 16, desc: 'Length of the UDP header plus data in bytes. Minimum 8 (header only).', example: '40' },
    { name: 'Checksum', bits: 16, desc: 'Detects corruption. Optional in IPv4, mandatory in IPv6. A corrupted datagram is simply dropped.', example: '0x1c46' },
  ],
  [{ name: 'Data', bits: 32, variable: true, desc: 'The payload. One send() becomes one datagram, so message boundaries are preserved, unlike TCP’s continuous byte stream.' }],
];

const concepts = [
  { title: 'Ports', tagline: 'Both use them', body: <p>TCP and UDP both add <strong>ports</strong> on top of IP, so one machine can run many network programs at once. A connection is identified by the 4-tuple: source IP, source port, destination IP, destination port. TCP port 443 and UDP port 443 are separate.</p> },
  { title: 'Byte stream vs datagrams', tagline: 'TCP has no “messages”', body: <><p>TCP delivers a continuous <strong>stream of bytes</strong>. If you send “HELLO” then “WORLD”, the receiver might read “HELLOWO” and then “RLD”. Applications must add their own framing (a length prefix, or a delimiter like HTTP’s blank line).</p><p>UDP preserves boundaries: each send is exactly one datagram received whole, or not at all.</p></> },
  { title: 'Flow control', tagline: 'Don’t overwhelm the receiver', body: <p>The receiver advertises a <strong>window</strong> (free buffer space) in every ACK. If a phone app is slow to read, its window shrinks toward zero and the server pauses. This protects the <em>receiver</em>.</p> },
  { title: 'Congestion control', tagline: 'Don’t overwhelm the network', body: <p>The sender also keeps its own limit, the <strong>congestion window (cwnd)</strong>, guessing how much the network can carry. It grows while things go well and shrinks on loss. This protects the <em>internet</em> from collapse. Modern variants: CUBIC (Linux default), BBR (Google).</p> },
  { title: 'Retransmission timeout', tagline: 'The last-resort timer', body: <p>TCP measures the round-trip time continuously and sets a timer (RTO) a bit above it. If no ACK arrives in time, it resends and doubles the timer (exponential backoff). Timeouts are slow, so fast retransmit on 3 duplicate ACKs usually catches losses first.</p> },
  { title: 'Head-of-line blocking', tagline: 'One lost packet holds up the rest', body: <p>Because TCP must deliver bytes in order, data that arrived after a lost packet waits in a buffer until the gap is filled. For a single file that’s fine. For many independent files on one connection (HTTP/2), one loss stalls them all. This is the main reason HTTP/3 moved to QUIC over UDP.</p> },
  { title: 'Nagle & delayed ACK', tagline: 'Batching tricks', body: <p>Nagle’s algorithm holds back tiny writes to send fewer, fuller packets; receivers delay ACKs briefly to combine them. Together they can add latency for chatty apps, so real-time apps often set <code>TCP_NODELAY</code>.</p> },
  { title: 'Built on UDP', tagline: 'Reliability in the app', body: <p>Many modern protocols use UDP only as a thin wrapper and add exactly the reliability they need: QUIC (HTTP/3) adds full reliability and encryption, WebRTC adds jitter buffers and selective retransmission, games resend only important events.</p> },
];

const scenariosGame = [
  { text: 'Downloading the PDF of your exam results.', answer: 'tcp', why: 'Every byte must arrive and be in the right order, or the file is corrupt. A small delay is fine.' },
  { text: 'Your player’s position in a multiplayer shooter, sent 30–60 times per second.', answer: 'udp', why: 'An old position is useless once a newer one exists. Waiting to resend it (TCP) would cause lag. Games use UDP and send fresh updates instead.' },
  { text: 'Voice and video in a live video call.', answer: 'udp', why: 'Real-time calls (WebRTC) use UDP. Audio that arrives 300 ms late is worse than a tiny glitch, so lost packets are concealed instead of resent.' },
  { text: 'Making a UPI payment from a banking app.', answer: 'tcp', why: 'It goes over HTTPS, which (until HTTP/3) runs on TCP. Correctness matters far more than a few milliseconds.' },
  { text: 'Asking DNS for the IP address of a website.', answer: 'udp', why: 'One small question, one small answer. A TCP handshake would double the time. If the reply is lost, the client just asks again.' },
  { text: 'Watching a live cricket match in a streaming app (about 10 seconds behind live).', answer: 'tcp', why: 'Surprise: most streaming apps download video in small chunks over HTTP, so TCP (or QUIC, which is also reliable). The few seconds of buffer hide any retransmission delay. Only truly interactive things like calls need raw UDP.' },
  { text: 'Sending an email.', answer: 'tcp', why: 'Email protocols (SMTP, IMAP) run over TCP. A missing paragraph is unacceptable.' },
  { text: 'Loading a website that uses HTTP/3.', answer: 'udp', why: 'Trick question: HTTP/3 runs on QUIC, which runs on UDP. But QUIC adds its own reliability, ordering and encryption on top, so you still get a perfect page.' },
];

export const quiz = [
  { q: 'What does TCP’s acknowledgment number “ack=5001” mean?', options: ['Packet number 5001 arrived', 'I have every byte before 5001; send 5001 next', 'Please resend byte 5001 only', 'The window is 5001 bytes'], answer: 1, why: 'TCP ACKs are cumulative and name the next byte expected.' },
  { q: 'Why does the TCP handshake cost a round trip before data?', options: ['To measure bandwidth', 'Both sides must agree on starting sequence numbers', 'To exchange encryption keys', 'To find the server’s IP address'], answer: 1, why: 'SYN / SYN-ACK / ACK synchronises the sequence numbers both sides will use. (Keys are TLS’s job; the IP comes from DNS.)' },
  { q: 'A packet is lost in a UDP stream. What happens by default?', options: ['UDP resends it after a timeout', 'The receiver asks for it again', 'Nothing. The application must handle it if it cares', 'The connection is reset'], answer: 2, why: 'UDP has no acknowledgements or retransmission. Apps like DNS retry themselves; live video just skips it.' },
  { q: 'Three duplicate ACKs arrive at a TCP sender. What does it do?', options: ['Close the connection', 'Fast retransmit the missing segment and reduce its sending rate', 'Double the congestion window', 'Wait for the retransmission timer'], answer: 1, why: 'Duplicate ACKs mean later data arrived but one segment is missing: resend it now and halve the congestion window.' },
  { q: 'Which statement about message boundaries is true?', options: ['TCP preserves them, UDP does not', 'UDP preserves them, TCP is a byte stream', 'Both preserve them', 'Neither preserves them'], answer: 1, why: 'Two TCP writes may arrive merged or split. Each UDP datagram arrives whole or not at all.' },
  { q: 'Flow control vs congestion control: which protects the network itself?', options: ['Flow control (receive window)', 'Congestion control (congestion window)', 'Both equally', 'Neither; routers do it'], answer: 1, why: 'Flow control protects a slow receiver; congestion control (cwnd) protects the shared network from overload.' },
];

export default function TcpUdp() {
  return (
    <article>
      <LessonHeader
        num={1}
        title="TCP vs UDP"
        oneLiner="Two ways to send data over the internet. TCP is the careful courier that guarantees everything arrives, in order. UDP is the fast thrower that sends and forgets."
        builds={[{ id: 'home', label: 'The Big Picture' }]}
      />

      <Section title="The problem they solve" intro={
        <>
          <p>The internet’s base layer, IP, makes <strong>no promises</strong>. A packet you send might be lost (a router was full), duplicated, delayed, or arrive after packets you sent later. IP also only knows machines, not which <em>program</em> on that machine should get the data.</p>
          <p>Both TCP and UDP add <strong>ports</strong> to reach the right program. TCP additionally turns IP’s chaos into a reliable, ordered stream. UDP deliberately doesn’t, so it stays as fast and simple as possible.</p>
        </>
      }>
        <div className="two-col">
          <Analogy title="TCP is a registered courier" icon="📦">
            <p>Every parcel is numbered and signed for. If one goes missing, it’s sent again. The receiver unpacks them strictly in order, even if parcel 5 arrived before parcel 4.</p>
            <p>Before sending anything, the courier phones to check you’re home (the handshake).</p>
          </Analogy>
          <Analogy title="UDP is shouting across a playground" icon="📣">
            <p>No setup, no confirmation. Most words arrive, a few get lost in the noise, and nobody repeats them.</p>
            <p>Perfect when only the latest information matters: a live score, your position in a game, the next 20 ms of someone’s voice.</p>
          </Analogy>
        </div>
      </Section>

      <Section title="Race them: same message, same lossy network" wide intro={
        <>
          <p>Press <strong>Send message</strong>. Both protocols send the same letters through the same network, and each packet’s first trip has identical luck in both lanes. Raise the packet loss and send again.</p>
        </>
      }>
        <PacketRace />
        <Callout kind="ask" title="What to notice">
          UDP finishes sooner but the app may get a broken message, with letters missing or out of order. TCP always delivers the exact message, but losses cost time: watch the sender’s
          window (the outlined boxes) get stuck at a missing packet until a duplicate-ACK or timer triggers a resend. Packets that arrive early wait in the receiver (amber) until the gap is filled.
        </Callout>
      </Section>

      <Section title="Step through TCP’s conversations" intro={<p>Use the tabs for opening a connection, sending data and recovering a loss, closing, and UDP for contrast. The labels under each machine are real TCP state names (you can see them with <code>netstat</code> or <code>ss</code>).</p>}>
        <SequencePlayer lanes={lanes} scenarios={scenarios} accent="var(--tcp)" />
      </Section>

      <Section title="Inside the headers" intro={<p>Every TCP packet carries at least 20 bytes of header; UDP carries 8. Click any field. The size difference alone tells you which one does more work.</p>}>
        <div className="stack">
          <HeaderDiagram title="TCP header" totalBytes="20–60 bytes" rows={tcpHeader} accent="var(--tcp)" />
          <HeaderDiagram title="UDP header" totalBytes="8 bytes, always" rows={udpHeader} accent="var(--udp)" />
        </div>
      </Section>

      <Section title="How fast should TCP send? Congestion control" intro={
        <>
          <p>If every computer sent as fast as it could, routers would overflow and the internet would collapse (this actually happened in 1986). So TCP keeps a <strong>congestion window</strong>: start small, grow quickly, back off hard when packets are lost.</p>
          <p>Press start, then drop packets or cause a timeout yourself. The repeating “sawtooth” you’ll see is TCP sharing bandwidth fairly with everyone else.</p>
        </>
      }>
        <CongestionChart />
        <Callout kind="info">
          This chart shows the classic textbook algorithm (TCP Reno). Real systems start with a window of about 10 packets, and use smarter growth curves: CUBIC is the default on Linux,
          Windows and macOS, and BBR (from Google) estimates bandwidth directly instead of waiting for losses.
        </Callout>
      </Section>

      <Section title="Concepts to click through">
        <ConceptGrid items={concepts} accent="var(--tcp)" />
      </Section>

      <Section title="Side by side">
        <CompareTable
          columns={['', 'TCP', 'UDP']}
          colors={[null, 'var(--tcp)', 'var(--udp)']}
          rows={[
            ['Connection', 'Yes: 3-way handshake first (1 RTT)', 'No: first packet carries data'],
            ['Reliability', 'Lost data is detected and resent', 'None: lost is lost'],
            ['Ordering', 'Always in order (buffers early arrivals)', 'Whatever order packets arrive in'],
            ['Data unit', 'Byte stream (no message boundaries)', 'Datagrams (boundaries preserved)'],
            ['Header size', '20–60 bytes', '8 bytes'],
            ['Flow & congestion control', 'Built in', 'None (app’s responsibility)'],
            ['Broadcast / multicast', 'No (one-to-one only)', 'Yes'],
            ['Head-of-line blocking', 'Yes, one loss delays later data', 'No'],
            ['Typical uses', 'Web (HTTP/1.1, HTTP/2), email, SSH, file transfer, databases', 'DNS, video calls, online games, live streaming, DHCP, NTP, QUIC/HTTP/3'],
          ]}
        />
      </Section>

      <Section title="Which would you choose?" intro={<p>Decide for each real situation before you click. A few are deliberately tricky.</p>}>
        <ScenarioGame items={scenariosGame} options={[{ value: 'tcp', label: 'TCP', color: 'var(--tcp)' }, { value: 'udp', label: 'UDP', color: 'var(--udp)' }]} title="Pick the protocol" />
      </Section>

      <Section title="See it on your own machine">
        <div className="two-col">
          <Terminal
            command="ss -tan state established | head -5"
            output={`Recv-Q Send-Q   Local Address:Port    Peer Address:Port
0      0        192.168.1.5:52144     142.250.183.14:443
0      0        192.168.1.5:41822     20.205.243.166:443
0      0        192.168.1.5:58310     104.16.132.229:443
0      0        192.168.1.5:39046     13.107.42.14:443`}
            note="Lists open TCP connections on Linux (macOS/Windows: netstat -an). Each line is one 4-tuple: your IP:port and the server’s IP:port."
          />
          <Terminal
            command="sudo tcpdump -n -c 3 'tcp[tcpflags] & tcp-syn != 0'"
            output={`IP 192.168.1.5.52144 > 142.250.183.14.443: Flags [S], seq 1000, win 64240, options [mss 1460,sackOK,TS,nop,wscale 7], length 0
IP 142.250.183.14.443 > 192.168.1.5.52144: Flags [S.], seq 5000, ack 1001, win 65535, options [mss 1412,sackOK,TS,nop,wscale 8], length 0
IP 192.168.1.5.52190 > 142.250.183.14.443: Flags [S], seq 2914, win 64240, options [mss 1460,sackOK,TS,nop,wscale 7], length 0`}
            note="Captures real handshakes. [S] = SYN, [S.] = SYN-ACK (the dot means ACK). Wireshark shows the same thing with a nicer interface."
          />
        </div>
      </Section>

      <Section title="Myths to bust">
        <MythList
          items={[
            { myth: 'UDP is always faster than TCP.', truth: 'UDP has less overhead and no handshake, but no congestion control either. Blasting UDP at a congested network causes more loss. And QUIC (UDP-based) does the same work as TCP; it’s faster because of smarter design, not because UDP is magic.' },
            { myth: 'TCP guarantees your data will be delivered.', truth: 'TCP guarantees that data is delivered correctly and in order, or that you get an error. It can’t beat a cut cable. It promises “all or I tell you”, not “always”.' },
            { myth: 'If I send two messages over TCP, the receiver reads two messages.', truth: 'TCP is a byte stream. Your two writes can be merged or split in any way. Every protocol on top of TCP (HTTP, WebSocket, databases) adds its own framing.' },
            { myth: 'UDP is unreliable, so serious apps avoid it.', truth: 'Your video calls, online games, DNS lookups and much of Google’s and Meta’s web traffic (HTTP/3) run over UDP. They add exactly the reliability they need on top.' },
          ]}
        />
      </Section>

      <Section title="Quick quiz">
        <Quiz questions={quiz} accent="var(--tcp)" />
      </Section>
    </article>
  );
}
