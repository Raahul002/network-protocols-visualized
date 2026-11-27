import { Laptop, Cpu, Search, Globe, Layers, Server } from 'lucide-react';
import SequencePlayer from '../components/SequencePlayer.jsx';
import HeaderDiagram from '../components/HeaderDiagram.jsx';
import ConceptGrid from '../components/ConceptGrid.jsx';
import Quiz from '../components/Quiz.jsx';
import Terminal from '../components/Terminal.jsx';
import { LessonHeader, Section, Analogy, Callout, CompareTable, MythList } from '../components/ui.jsx';
import { DomainBreakdown, TtlSim } from '../sims/DnsSims.jsx';

const G = 'var(--dns)';
const lanes = [
  { id: 'b', label: 'Browser', icon: Laptop },
  { id: 'os', label: 'Your OS', sub: 'stub resolver', icon: Cpu },
  { id: 'r', label: 'Recursive resolver', sub: 'ISP / 1.1.1.1', icon: Search },
  { id: 'root', label: 'Root server', sub: '“.”', icon: Globe },
  { id: 'tld', label: 'TLD server', sub: '.com', icon: Layers },
  { id: 'auth', label: 'Authoritative', sub: 'example.com', icon: Server },
];

const IP = '203.0.113.80';

const cold = {
  id: 'cold',
  name: 'First visit (nothing cached)',
  intro: <><p>You open <code>www.example.com</code> for the first time and nobody has it cached. Watch how the <strong>recursive resolver</strong> does all the legwork, asking three different servers.</p><p className="small muted">Addresses here are reserved documentation examples, not real servers.</p></>,
  brackets: [{ from: 5, to: 10, label: 'resolver walks the tree' }],
  steps: [
    { from: 'b', to: 'b', label: 'own cache: miss', title: 'The browser checks its own cache', text: <p>Browsers keep a small DNS cache (in Chrome you can see it at <code>chrome://net-internals/#dns</code>). Nothing here yet.</p> },
    { from: 'b', to: 'os', label: 'resolve name', color: G, title: 'Ask the operating system', text: <p>The browser calls the OS (e.g. <code>getaddrinfo()</code>). The OS part that does this is called the <strong>stub resolver</strong>: it doesn’t walk the tree itself, it just forwards questions.</p> },
    { from: 'os', to: 'os', label: 'hosts + cache: miss', title: 'OS checks the hosts file and its cache', text: <p>First the <code>hosts</code> file (<code>/etc/hosts</code>, or <code>C:\Windows\System32\drivers\etc\hosts</code>), then the OS cache. Still nothing.</p> },
    { from: 'os', to: 'r', label: 'A? www.example.com', color: G, title: 'Ask the recursive resolver', text: <p>Sent over <strong>UDP port 53</strong> to the resolver your network gave you (via DHCP) or one you chose, like 1.1.1.1 or 8.8.8.8. The <code>RD</code> flag says “recursion desired: please find the full answer for me”.</p>, fields: [['Transport', 'UDP, port 53'], ['Question', 'www.example.com, type A, class IN'], ['Flags', 'RD=1 (recursion desired)'], ['ID', '0x4a1f (random, to match the reply)']] },
    { from: 'r', to: 'r', label: 'cache: miss', title: 'Resolver checks its big shared cache', text: <p>A resolver serves thousands of users, so popular names are almost always cached. Not this time.</p> },
    { from: 'r', to: 'root', label: 'A? www.example.com', color: G, title: 'Ask a root server', text: <p>The resolver starts at the top. It knows root server addresses from a built-in “root hints” file. Modern resolvers often send only the part the root needs (<code>com</code>). This privacy feature is called QNAME minimisation.</p> },
    { from: 'root', to: 'r', label: 'referral: .com', color: G, title: 'Root: “I don’t know, ask the .com servers”', text: <p>Root servers don’t know any website’s address. They only know who runs each TLD, so they answer with a <strong>referral</strong>: the name servers for <code>.com</code>, plus their IP addresses (“glue”) to save another lookup.</p>, fields: [['Authority', 'com. NS a.gtld-servers.net. (and 12 more)'], ['Additional (glue)', 'a.gtld-servers.net. A 192.5.6.30'], ['TTL', '172800 s (2 days)']] },
    { from: 'r', to: 'tld', label: 'A? www.example.com', color: G, title: 'Ask a .com TLD server', text: <p>Same question, one level down.</p> },
    { from: 'tld', to: 'r', label: 'referral: example', color: G, title: '.com: “ask example.com’s own servers”', text: <p>The .com servers know which name servers every .com domain uses, because the domain owner set them at their registrar. Another referral.</p>, fields: [['Authority', 'example.com. NS ns1.example.com.'], ['Glue', 'ns1.example.com. A 198.51.100.53']] },
    { from: 'r', to: 'auth', label: 'A? www.example.com', color: G, title: 'Ask the authoritative server', text: <p>This server is the source of truth for <code>example.com</code>: it holds the zone file the owner edits.</p> },
    { from: 'auth', to: 'r', label: `A ${IP}`, color: G, title: 'The real answer', text: <p>An actual answer, marked <code>AA</code> (authoritative answer), with a <strong>TTL</strong> saying how long it may be cached.</p>, fields: [['Answer', `www.example.com. 3600 IN A ${IP}`], ['Flags', 'QR=1, AA=1'], ['TTL', '3600 s (1 hour)']] },
    { from: 'r', to: 'r', label: 'cache for 3600 s', title: 'Resolver caches everything it learned', text: <p>It caches the final answer <em>and</em> the referrals. The next person asking about any .com name skips the root, and the next person asking about www.example.com gets an instant answer.</p> },
    { from: 'r', to: 'os', label: `A ${IP}`, color: G, title: 'Answer back to your OS', text: <p>Flags now include <code>RA</code> (recursion available). The OS caches it too.</p> },
    { from: 'os', to: 'b', label: IP, color: G, title: 'The browser can finally connect', text: <p>With the IP address in hand, the browser opens a TCP or QUIC connection to <code>{IP}</code>.</p> },
  ],
  outro: <p>Four network round trips (resolver ↔ root, TLD, authoritative) on a cold cache, often 50–200 ms total. That’s why caching at every level matters so much.</p>,
};

const warm = {
  id: 'warm',
  name: 'Popular site (cached)',
  intro: <p>Someone else using the same resolver visited this site 13 minutes ago. Watch how short the trip becomes.</p>,
  steps: [
    { from: 'b', to: 'b', label: 'own cache: miss', title: 'Browser cache: miss', text: <p>You haven’t visited it yourself recently.</p> },
    { from: 'b', to: 'os', label: 'resolve name', color: G, title: 'Ask the OS', text: <p>Same as before.</p> },
    { from: 'os', to: 'r', label: 'A? www.example.com', color: G, title: 'Ask the resolver', text: <p>Same question as before…</p> },
    { from: 'r', to: 'r', label: 'cache HIT (2810 s left)', title: 'Cache hit!', text: <p>The resolver answered this exact question for another user 13 minutes ago. 3600 − 790 = 2810 seconds of TTL remain, so no need to ask anyone.</p> },
    { from: 'r', to: 'os', label: `A ${IP} TTL 2810`, color: G, title: 'Instant answer', text: <p>The answer carries the <em>remaining</em> TTL, so every cache downstream expires at the same moment.</p> },
    { from: 'os', to: 'b', label: IP, color: G, title: 'Done in a few milliseconds', text: <p>Most DNS lookups in real life look like this.</p> },
  ],
  outro: <p>This is why the first visit to an obscure site can feel slower than visiting a popular one.</p>,
};

const nx = {
  id: 'nx',
  name: 'Typo (name doesn’t exist)',
  intro: <p>You typed <code>wwww.example.com</code> (four w’s). The root and .com referrals are already cached, so the resolver goes straight to example.com’s server.</p>,
  steps: [
    { from: 'b', to: 'os', label: 'resolve name', color: G, title: 'Ask the OS', text: <p>Nothing cached for this name.</p> },
    { from: 'os', to: 'r', label: 'A? wwww.example.com', color: G, title: 'Ask the resolver', text: <p>The resolver already knows (from cache) which servers handle example.com.</p> },
    { from: 'r', to: 'auth', label: 'A? wwww.example.com', color: G, title: 'Skip straight to the authoritative server', text: <p>Cached referrals let it skip the root and TLD entirely.</p> },
    { from: 'auth', to: 'r', label: 'NXDOMAIN', color: 'var(--bad)', title: '“No such name”', text: <p>The response code <code>NXDOMAIN</code> (non-existent domain) comes with the zone’s SOA record, which tells the resolver how long to remember this “no”.</p>, fields: [['RCODE', '3 (NXDOMAIN)'], ['Authority', 'example.com. SOA … minimum 3600']] },
    { from: 'r', to: 'r', label: 'cache the “no”', title: 'Negative caching', text: <p>Remembering failures protects authoritative servers from floods of questions about names that don’t exist.</p> },
    { from: 'r', to: 'os', label: 'NXDOMAIN', color: 'var(--bad)', title: 'Answer passes back', text: <p>The OS reports that the name could not be resolved.</p> },
    { from: 'os', to: 'b', label: 'error page', color: 'var(--bad)', title: '“This site can’t be reached”', text: <p>Chrome shows <code>DNS_PROBE_FINISHED_NXDOMAIN</code>. The browser never even tried to connect, because there was no address to connect to.</p> },
  ],
};

const dnsHeader = [
  [{ name: 'ID', bits: 16, desc: 'A random number chosen by the asker. The reply copies it so the asker can match answers to questions. Randomness also makes forged answers harder (cache-poisoning defence).', example: '0x4a1f' }],
  [
    { name: 'QR', short: 'QR', bits: 1, desc: 'Query (0) or Response (1).' },
    { name: 'Opcode', bits: 4, desc: 'Kind of query. Almost always 0 = standard query.' },
    { name: 'AA', short: 'AA', bits: 1, desc: 'Authoritative Answer: the responding server is the source of truth for this name (not a cache).' },
    { name: 'TC', short: 'TC', bits: 1, desc: 'Truncated: the answer didn’t fit in the UDP packet. The client should retry over TCP.' },
    { name: 'RD', short: 'RD', bits: 1, desc: 'Recursion Desired: “please find the full answer for me”. Set by stub resolvers.' },
    { name: 'RA', short: 'RA', bits: 1, desc: 'Recursion Available: the server is willing to do recursive lookups.' },
    { name: 'Z', short: 'Z', bits: 1, desc: 'Reserved, must be zero.' },
    { name: 'AD', short: 'AD', bits: 1, desc: 'Authenticated Data: the resolver verified this answer with DNSSEC.' },
    { name: 'CD', short: 'CD', bits: 1, desc: 'Checking Disabled: the client asks the resolver not to do DNSSEC validation.' },
    { name: 'RCODE', bits: 4, desc: 'Result: 0 NOERROR, 2 SERVFAIL (the server failed), 3 NXDOMAIN (the name doesn’t exist), 5 REFUSED.', example: '3 = NXDOMAIN' },
  ],
  [
    { name: 'QDCOUNT', bits: 16, desc: 'Number of questions (practically always 1).', example: '1' },
    { name: 'ANCOUNT', bits: 16, desc: 'Number of answer records.', example: '1' },
  ],
  [
    { name: 'NSCOUNT', bits: 16, desc: 'Number of authority records (e.g. NS records in a referral).', example: '13' },
    { name: 'ARCOUNT', bits: 16, desc: 'Number of additional records (e.g. glue A records, or the EDNS OPT record).', example: '1' },
  ],
  [{ name: 'Question, Answer, Authority, Additional sections', bits: 32, variable: true, desc: 'The actual content. Names are encoded as length-prefixed labels: 3www7example3com0. A compression trick reuses repeated names inside one message.' }],
];

const records = [
  { title: 'A', tagline: 'Name → IPv4 address', body: <p>The most common record. Several A records for one name spread load across several servers.</p>, example: 'www.example.com.   300   IN  A      203.0.113.80' },
  { title: 'AAAA', tagline: 'Name → IPv6 address', body: <p>“Quad-A”, because an IPv6 address is four times longer than IPv4 (128 bits). Modern devices ask for both A and AAAA and prefer IPv6 when it works.</p>, example: 'www.example.com.   300   IN  AAAA   2001:db8::80' },
  { title: 'CNAME', tagline: 'Alias → another name', body: <p>“This name is really that name; go look that up.” Common for CDNs. A CNAME can’t sit at the bare domain (example.com) alongside other records.</p>, example: 'shop.example.com.  3600  IN  CNAME  example.cdn-provider.net.' },
  { title: 'MX', tagline: 'Where to deliver email', body: <p>Mail servers for the domain, with a priority (lower = preferred).</p>, example: 'example.com.  3600  IN  MX  10 mail1.example.com.\nexample.com.  3600  IN  MX  20 mail2.example.com.' },
  { title: 'NS', tagline: 'Who is authoritative', body: <p>The name servers responsible for a zone. Parent zones hold NS records to <em>delegate</em> to children. That’s what the referrals in the animation are.</p>, example: 'example.com.  172800  IN  NS  ns1.example.com.' },
  { title: 'TXT', tagline: 'Free text, used for proofs', body: <p>Used to prove domain ownership (Google, Let’s Encrypt DNS challenges) and for email anti-spoofing: SPF, DKIM and DMARC all live in TXT records.</p>, example: 'example.com.  3600  IN  TXT  "v=spf1 include:_spf.google.com ~all"' },
  { title: 'SOA', tagline: 'Zone’s admin details', body: <p>Start of Authority: primary server, admin email, serial number, refresh timers, and the negative-caching TTL used for NXDOMAIN answers.</p>, example: 'example.com. 3600 IN SOA ns1.example.com. admin.example.com. (\n    2026111601 7200 3600 1209600 3600 )' },
  { title: 'PTR', tagline: 'IP → name (reverse DNS)', body: <p>The opposite lookup, under the special <code>in-addr.arpa</code> zone with the IP written backwards. Mail servers check it to fight spam.</p>, example: '80.113.0.203.in-addr.arpa.  IN  PTR  www.example.com.' },
  { title: 'SRV', tagline: 'Service location + port', body: <p>Where to find a service and on which port: used by SIP (voice), XMPP chat, Minecraft servers and Active Directory.</p>, example: '_sip._tcp.example.com.  IN  SRV  10 60 5060 sip.example.com.' },
  { title: 'CAA', tagline: 'Which CAs may issue certificates', body: <p>Limits which Certificate Authorities may issue TLS certificates for the domain. CAs must check it before issuing. (Connects to the TLS lesson.)</p>, example: 'example.com.  IN  CAA  0 issue "letsencrypt.org"' },
  { title: 'HTTPS / SVCB', tagline: 'Connection hints, incl. HTTP/3', body: <p>A newer record that tells browsers, before connecting, that the site supports HTTP/3 (<code>alpn=h3</code>), plus IP hints and Encrypted Client Hello keys. It saves a round trip. (Connects to the HTTP/3 lesson.)</p>, example: 'example.com.  300  IN  HTTPS  1 . alpn="h3,h2" ipv4hint=203.0.113.80' },
];

const concepts = [
  { title: 'Why UDP?', tagline: 'One question, one answer', body: <p>Most DNS messages fit in a single small packet. A TCP handshake would double the time for no benefit. If a reply is lost, the client simply asks again after a timeout.</p> },
  { title: 'When TCP?', tagline: 'Big answers & zone copies', body: <p>If an answer is too large for UDP, the server sets the <code>TC</code> (truncated) flag and the client retries over TCP port 53. Zone transfers between servers (AXFR) always use TCP. EDNS(0) lets UDP carry bigger answers (~1232 bytes is the safe size today).</p> },
  { title: 'Recursive vs authoritative', tagline: 'Two different jobs', body: <p><strong>Recursive resolvers</strong> (your ISP, 1.1.1.1, 8.8.8.8) answer anyone’s questions by asking around and caching. <strong>Authoritative servers</strong> answer only for zones they own, from their own data. Mixing them up is a common exam mistake.</p> },
  { title: 'Anycast', tagline: 'One IP, many locations', body: <p>The same IP address (like 1.1.1.1 or a root server’s address) is announced from hundreds of places, and the internet routes you to the nearest one. Fast and very hard to knock offline.</p> },
  { title: 'Cache poisoning', tagline: 'Tricking a resolver', body: <p>An attacker floods a resolver with forged answers hoping one matches the random ID and port, making a bank’s name point to a fake IP for everyone using that resolver (the Kaminsky attack, 2008). Defences: random IDs and ports, and DNSSEC.</p> },
  { title: 'DNSSEC', tagline: 'Signed answers', body: <p>Each zone signs its records; the parent vouches for the child’s key (a chain of trust up to the root). Resolvers can then prove an answer is genuine. It does <em>not</em> encrypt anything: everyone can still see what you looked up.</p> },
  { title: 'DoH and DoT', tagline: 'Encrypted lookups', body: <p>DNS over TLS (port 853) and DNS over HTTPS (port 443) encrypt the conversation between you and your resolver, so the café Wi-Fi or ISP can’t see or alter your lookups. Browsers like Firefox and Chrome can use DoH.</p> },
  { title: 'Reverse DNS', tagline: 'From IP back to name', body: <p>PTR records under <code>in-addr.arpa</code> (IPv4) and <code>ip6.arpa</code> (IPv6) map addresses back to names, used for logging and email reputation.</p> },
];

export const quiz = [
  { q: 'Which server actually stores the A record for www.example.com?', options: ['A root server', 'The .com TLD server', 'example.com’s authoritative name server', 'Your ISP’s recursive resolver'], answer: 2, why: 'Root and TLD servers only refer you onward. The authoritative server holds the zone’s records. Resolvers just cache copies.' },
  { q: 'You changed your site’s IP 10 minutes ago. Some users still reach the old server. Why?', options: ['DNS is being “pushed” slowly around the world', 'Resolvers are still serving a cached answer until its TTL expires', 'The root servers haven’t updated yet', 'Browsers never re-check DNS'], answer: 1, why: 'Nothing is pushed. Caches keep the old answer until its TTL runs out. Lower the TTL a day before moving servers.' },
  { q: 'Why does DNS normally use UDP rather than TCP?', options: ['UDP is encrypted', 'Questions and answers usually fit in one packet, so a handshake would only add delay', 'TCP can’t carry text', 'UDP guarantees delivery'], answer: 1, why: 'A TCP handshake would add a full round trip to a tiny exchange. DNS falls back to TCP when answers are too big.' },
  { q: 'What does a root server reply when asked for www.example.com?', options: ['The IP address', 'NXDOMAIN', 'A referral to the .com name servers', 'Nothing; roots only talk to TLDs'], answer: 2, why: 'Root servers only know who runs each top-level domain, so they answer with a referral.' },
  { q: 'Which statement about DNSSEC is correct?', options: ['It encrypts DNS so nobody can see your lookups', 'It proves answers are genuine using signatures, but doesn’t hide them', 'It replaces UDP with TLS', 'It speeds up DNS'], answer: 1, why: 'DNSSEC is about authenticity. For privacy you need DoH or DoT.' },
  { q: 'Which record type tells a browser that a site supports HTTP/3 before connecting?', options: ['MX', 'CNAME', 'HTTPS (SVCB)', 'PTR'], answer: 2, why: 'The HTTPS record can carry alpn="h3", letting the browser try QUIC immediately.' },
];

export default function Dns() {
  return (
    <article>
      <LessonHeader
        num={2}
        title="DNS"
        oneLiner="The internet’s phone book. You remember names like google.com; computers need numbers like 142.250.183.14. DNS translates, in milliseconds, billions of times a day."
        builds={[{ id: 'tcp-udp', label: 'TCP vs UDP' }]}
      />

      <Section title="The problem" intro={
        <>
          <p>Every packet needs a destination <strong>IP address</strong>, but humans can’t remember numbers, and servers change addresses all the time. We need a lookup service.</p>
          <p>One giant phone book on one computer couldn’t survive billions of lookups or millions of daily changes. So DNS is a <strong>distributed, hierarchical database</strong>: nobody knows everything, but everybody knows who to ask next.</p>
        </>
      }>
        <Analogy title="Like asking a well-connected friend" icon="📇">
          <p>You ask a friend (the <strong>resolver</strong>) for Priya’s number. They don’t know it, so they ask the national directory (<strong>root</strong>): “Ask the Mumbai office.” The Mumbai office (<strong>TLD</strong>) says: “Ask Priya’s company reception.” Reception (<strong>authoritative server</strong>) gives the number.</p>
          <p>Your friend writes it down for a while (<strong>cache + TTL</strong>), so the next person who asks gets it instantly.</p>
        </Analogy>
      </Section>

      <Section title="Reading a domain name" intro={<p>A domain name is a path through a tree, written backwards. Type your college’s domain, or pick one.</p>}>
        <DomainBreakdown />
      </Section>

      <Section title="Watch a lookup, step by step" wide intro={<p>Six machines take part. Try all three tabs: a first visit, a cached visit, and a typo.</p>}>
        <SequencePlayer lanes={lanes} scenarios={[cold, warm, nx]} accent={G} wide />
        <Callout kind="info" title="Recursive vs iterative">
          Your OS asks the resolver <strong>recursively</strong> (“get me the final answer”). The resolver asks root, TLD and authoritative servers <strong>iteratively</strong> (“tell me what you know, I’ll take it from there”).
        </Callout>
      </Section>

      <Section title="Caching and TTL: why “DNS propagation” takes time" intro={
        <p>Look up the name a few times (the first is a miss, then hits). Then press <strong>Move the site to a new IP</strong> and keep looking up. Notice what users get until the TTL runs out.</p>
      }>
        <TtlSim />
        <Callout kind="tip" title="Real-world tip">
          Before migrating a website, lower its TTL (e.g. from 86400 to 300 seconds) a day in advance. After the move, old answers vanish from caches within 5 minutes instead of a day. Raise it again afterwards to reduce load.
        </Callout>
      </Section>

      <Section title="Record types" intro={<p>A DNS zone is a list of records. Click each type to see what it’s for and how it looks in a zone file.</p>}>
        <ConceptGrid items={records} accent={G} columns="150px" />
      </Section>

      <Section title="Inside a DNS message" intro={<p>Every DNS question and answer starts with this fixed 12-byte header. Click the flags. Several appeared in the animation above.</p>}>
        <HeaderDiagram title="DNS header" totalBytes="12 bytes + sections" rows={dnsHeader} accent={G} />
      </Section>

      <Section title="How DNS stays fast and safe">
        <ConceptGrid items={concepts} accent={G} />
        <div style={{ marginTop: '1.25rem' }}>
          <CompareTable
            columns={['', 'Classic DNS', 'DNS over TLS (DoT)', 'DNS over HTTPS (DoH)', 'DNSSEC']}
            colors={[null, 'var(--dns)', 'var(--tls)', 'var(--http)', 'var(--ink-2)']}
            rows={[
              ['Port / transport', 'UDP 53 (TCP 53 fallback)', 'TCP 853 + TLS', 'TCP 443 + HTTPS (or HTTP/3)', 'Works with any of them'],
              ['Encrypted on the wire?', 'No', 'Yes', 'Yes', 'No'],
              ['Proves answers are genuine?', 'No', 'Only that the resolver is genuine', 'Only that the resolver is genuine', 'Yes, end to end via signatures'],
              ['Hides lookups from café Wi-Fi / ISP?', 'No', 'Yes (but port 853 stands out)', 'Yes, looks like normal web traffic', 'No'],
              ['Who still sees your lookups', 'Everyone on the path', 'Your chosen resolver', 'Your chosen resolver', 'Everyone on the path'],
            ]}
          />
        </div>
      </Section>

      <Section title="Try it yourself">
        <div className="two-col">
          <Terminal
            command="dig www.example.com"
            output={`; <<>> DiG 9.18.28 <<>> www.example.com
;; ->>HEADER<<- opcode: QUERY, status: NOERROR, id: 18975
;; flags: qr rd ra; QUERY: 1, ANSWER: 1, AUTHORITY: 0, ADDITIONAL: 1

;; QUESTION SECTION:
;www.example.com.            IN    A

;; ANSWER SECTION:
www.example.com.     2810    IN    A     ${IP}

;; Query time: 4 msec
;; SERVER: 1.1.1.1#53(1.1.1.1) (UDP)
;; MSG SIZE  rcvd: 60`}
            note="Linux/macOS. On Windows use: nslookup www.example.com. Notice the flags qr, rd, ra from the header diagram, the remaining TTL (2810) and (UDP)."
          />
          <Terminal
            command="dig +trace www.example.com"
            output={`.                518400  IN  NS  a.root-servers.net.
.                518400  IN  NS  b.root-servers.net.
;; Received 239 bytes from 1.1.1.1#53(1.1.1.1) in 3 ms

com.             172800  IN  NS  a.gtld-servers.net.
com.             172800  IN  NS  b.gtld-servers.net.
;; Received 1170 bytes from 198.41.0.4#53(a.root-servers.net) in 24 ms

example.com.     172800  IN  NS  ns1.example.com.
;; Received 331 bytes from 192.5.6.30#53(a.gtld-servers.net) in 31 ms

www.example.com. 3600    IN  A   ${IP}
;; Received 60 bytes from 198.51.100.53#53(ns1.example.com) in 92 ms`}
            note="+trace makes dig walk the tree itself, exactly like the resolver in the animation: root → .com → authoritative. (Sample output with example addresses.)"
          />
        </div>
      </Section>

      <Section title="Myths to bust">
        <MythList
          items={[
            { myth: 'DNS changes take 24–48 hours to “propagate” around the world.', truth: 'Nothing propagates. Caches keep old answers until their TTL expires. With a 300-second TTL, a change is visible everywhere within about 5 minutes.' },
            { myth: 'There are only 13 root servers in the world.', truth: 'There are 13 root server identities (a to m), run by 12 organisations, but each is copied to many sites via anycast: well over a thousand machines worldwide.' },
            { myth: 'DNSSEC encrypts my DNS lookups.', truth: 'DNSSEC only signs answers so they can’t be forged. Anyone on the path can still read them. Encryption comes from DoH or DoT.' },
            { myth: 'Incognito mode hides which sites I look up.', truth: 'Incognito only stops your browser saving history locally. Your resolver (and anyone on the path, if DNS isn’t encrypted) still sees every lookup.' },
          ]}
        />
      </Section>

      <Section title="Quick quiz">
        <Quiz questions={quiz} accent={G} />
      </Section>
    </article>
  );
}
