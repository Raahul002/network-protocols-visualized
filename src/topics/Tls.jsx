import { Laptop, Server } from 'lucide-react';
import SequencePlayer from '../components/SequencePlayer.jsx';
import ConceptGrid from '../components/ConceptGrid.jsx';
import Quiz from '../components/Quiz.jsx';
import Terminal from '../components/Terminal.jsx';
import { LessonHeader, Section, Analogy, Callout, CompareTable, MythList } from '../components/ui.jsx';
import { EavesdropSim, PaintMixing, CertChain, CipherSuite } from '../sims/TlsSims.jsx';

const V = 'var(--tls)';
const lanes = [
  { id: 'c', label: 'Client', sub: 'browser', icon: Laptop, state: 'no keys' },
  { id: 's', label: 'Server', sub: 'shop.example', icon: Server, state: 'no keys' },
];

const tls13 = {
  id: 'tls13',
  name: 'TLS 1.3 (1 round trip)',
  intro: <p>The modern handshake, used by most HTTPS connections today. The client <em>guesses</em> the key exchange method and sends its key share immediately, which saves a whole round trip compared to TLS 1.2. Watch the key status under each machine.</p>,
  brackets: [{ from: 1, to: 7, label: '1 RTT' }],
  steps: [
    { from: 'c', to: 'c', label: 'TCP connected', title: 'TCP connection is ready', text: <p>TLS runs on top of an already-open TCP connection (the 3-way handshake from Lesson 1 has already happened). Nothing is encrypted yet.</p> },
    { from: 'c', to: 's', label: 'ClientHello', color: V, title: 'ClientHello: “Here’s what I can do, and my half of the key”', text: <p>Sent in plain text. The most important part is the <strong>key_share</strong>: the client’s public Diffie–Hellman value (the “mixed paint” from the animation below). It also says which site it wants (SNI) and which app protocols it speaks (ALPN).</p>, fields: [['supported_versions', 'TLS 1.3'], ['random', '32 random bytes'], ['cipher_suites', 'AES_128_GCM_SHA256, AES_256_GCM_SHA384, CHACHA20_POLY1305_SHA256'], ['key_share', 'X25519MLKEM768 + X25519 public keys'], ['server_name (SNI)', 'shop.example'], ['ALPN', 'h2, http/1.1'], ['signature_algorithms', 'ecdsa_secp256r1_sha256, rsa_pss_rsae_sha256, …']] },
    { from: 's', to: 's', label: 'pick + derive keys', states: { s: 'handshake keys' }, color: V, title: 'Server computes the shared secret', text: <p>The server picks a cipher suite, generates its own key share and combines it with the client’s. Through HKDF it derives <em>handshake keys</em>. It can encrypt from now on.</p> },
    { from: 's', to: 'c', label: 'ServerHello', color: V, title: 'ServerHello: “Agreed. Here’s my half.”', text: <p>The last plain-text message. It carries the server’s key share and chosen suite. Once the client reads it, the client can compute the same secret.</p>, fields: [['cipher_suite', 'TLS_AES_128_GCM_SHA256'], ['key_share', 'X25519 public key (32 bytes)']] },
    { from: 's', to: 'c', label: 'EncryptedExtensions', color: V, encrypted: true, title: 'Everything from here on is encrypted', text: <p>Extra settings, now hidden from eavesdroppers, including the chosen ALPN protocol (<code>h2</code>). In TLS 1.2 these were visible.</p>, fields: [['ALPN', 'h2']] },
    { from: 's', to: 'c', label: 'Certificate', color: V, encrypted: true, title: 'Certificate: “Here’s my ID card”', text: <p>The server’s certificate chain (leaf + intermediate). It binds the name <code>shop.example</code> to a public key, signed by a Certificate Authority. Encrypted in TLS 1.3, so observers can’t read it.</p> },
    { from: 's', to: 'c', label: 'CertificateVerify', color: V, encrypted: true, title: 'CertificateVerify: “Proof I own that ID”', text: <p>A signature over the entire handshake so far, made with the certificate’s <strong>private key</strong>. An attacker who copied the certificate (it’s public) can’t produce this without the private key.</p> },
    { from: 's', to: 'c', label: 'Finished', color: V, encrypted: true, states: { s: 'app keys' }, title: 'Server Finished', text: <p>A MAC over the whole transcript. If anyone changed even one byte of the handshake (e.g. to downgrade the cipher), this won’t match.</p> },
    { from: 'c', to: 'c', label: 'verify + derive keys', color: V, states: { c: 'app keys' }, title: 'Client checks everything', text: <p>Is the certificate chain trusted? Does the name match? Is it in date? Is the CertificateVerify signature valid? Does Finished match? (Try breaking these in the certificate demo below.) Then it derives the <em>application keys</em>.</p> },
    { from: 'c', to: 's', label: 'Finished', color: V, encrypted: true, title: 'Client Finished', text: <p>The client confirms its view of the handshake too.</p> },
    { from: 'c', to: 's', label: 'GET / (app data)', color: 'var(--http)', encrypted: true, tag: 'HTTP', title: 'Encrypted HTTP can flow', text: <p>The request goes out right behind the Finished message, in the same flight. Total cost: <strong>one round trip</strong> for TLS.</p> },
  ],
  outro: <p>TCP (1 RTT) + TLS 1.3 (1 RTT) = 2 round trips before the request. TLS 1.2 needed 3. HTTP/3 merges both into a single round trip.</p>,
};

const tls12 = {
  id: 'tls12',
  name: 'TLS 1.2 (2 round trips)',
  intro: <p>The older handshake, still supported by many servers. The client doesn’t send a key share up front, so key agreement needs an extra round trip, and the certificate travels in plain text.</p>,
  brackets: [{ from: 0, to: 4, label: 'RTT 1' }, { from: 5, to: 9, label: 'RTT 2' }],
  steps: [
    { from: 'c', to: 's', label: 'ClientHello', color: V, title: 'ClientHello (no key share)', text: <p>“Here are the cipher suites I support.” It can’t send a key share yet because it doesn’t know which method the server will choose.</p> },
    { from: 's', to: 'c', label: 'ServerHello', color: V, title: 'ServerHello', text: <p>Server picks e.g. <code>TLS_ECDHE_RSA_WITH_AES_128_GCM_SHA256</code>.</p> },
    { from: 's', to: 'c', label: 'Certificate', color: V, title: 'Certificate (visible to observers!)', text: <p>Sent unencrypted in TLS 1.2, so anyone watching can read which certificate (and therefore which site) you are connecting to.</p> },
    { from: 's', to: 'c', label: 'ServerKeyExchange', color: V, title: 'ServerKeyExchange', text: <p>The server’s ECDHE public value, signed with its certificate’s private key.</p> },
    { from: 's', to: 'c', label: 'ServerHelloDone', color: V, title: 'ServerHelloDone', text: <p>“Your turn.” That completes round trip 1.</p> },
    { from: 'c', to: 's', label: 'ClientKeyExchange', color: V, states: { c: 'session keys' }, title: 'ClientKeyExchange', text: <p>Only now does the client send its key share. Both sides compute the shared secret.</p> },
    { from: 'c', to: 's', label: 'ChangeCipherSpec', color: V, title: 'ChangeCipherSpec', text: <p>“Everything I send after this is encrypted.”</p> },
    { from: 'c', to: 's', label: 'Finished', color: V, encrypted: true, title: 'Client Finished', text: <p>Encrypted verification of the handshake.</p> },
    { from: 's', to: 'c', label: 'ChangeCipherSpec', color: V, states: { s: 'session keys' }, title: 'Server ChangeCipherSpec', text: <p>The server switches to encryption too.</p> },
    { from: 's', to: 'c', label: 'Finished', color: V, encrypted: true, title: 'Server Finished', text: <p>That completes round trip 2.</p> },
    { from: 'c', to: 's', label: 'GET / (app data)', color: 'var(--http)', encrypted: true, tag: 'HTTP', title: 'Now the request can go', text: <p>Two full round trips of TLS before any HTTP. On a 150 ms link, that’s 300 ms just for security setup.</p> },
  ],
};

const resume = {
  id: 'zero',
  name: 'TLS 1.3 resumption + 0-RTT',
  intro: <p>You visited this site yesterday. The server gave you a <strong>session ticket</strong> (a pre-shared key). Now the client can send its request in the very first flight: zero round trips of waiting.</p>,
  steps: [
    { from: 'c', to: 'c', label: 'have PSK ticket', color: V, states: { c: 'early keys' }, title: 'Saved ticket from last time', text: <p>The client derives “early” keys from the saved pre-shared key (PSK).</p> },
    { from: 'c', to: 's', label: 'ClientHello + PSK', color: V, title: 'ClientHello with pre_shared_key and early_data', text: <p>It also includes a fresh key share, so the new session still gets forward secrecy.</p> },
    { from: 'c', to: 's', label: 'GET / (0-RTT)', color: 'var(--http)', encrypted: true, tag: '0-RTT', title: 'Request sent immediately (early data)', text: <p>Encrypted with the early keys, sent before the server has said anything.</p> },
    { from: 's', to: 'c', label: 'ServerHello…Finished', color: V, encrypted: true, states: { s: 'app keys' }, title: 'Short server reply, no certificate needed', text: <p>The PSK already proves who the server is, so no Certificate or CertificateVerify is sent.</p> },
    { from: 's', to: 'c', label: '200 OK', color: 'var(--http)', encrypted: true, tag: 'HTTP', title: 'Response to the early request', text: <p>The page arrives after one round trip in total, the same time as an unencrypted request would take.</p> },
    { from: 'c', to: 's', label: 'Finished', color: V, encrypted: true, states: { c: 'app keys' }, title: 'Client Finished', text: <p>Handshake complete.</p> },
  ],
  outro: <p><strong>Catch:</strong> an attacker can record and <em>replay</em> 0-RTT data. So servers only allow it for safe, repeatable requests like <code>GET</code>, never for “transfer ₹500”.</p>,
};

const concepts = [
  { title: 'Symmetric encryption', tagline: 'One shared key, very fast', body: <p>The same key locks and unlocks (AES, ChaCha20). Fast enough for gigabytes per second. The catch: both sides need the same key, and you can’t just send it over the network in the clear. TLS uses symmetric encryption for all your actual data.</p> },
  { title: 'Asymmetric (public-key)', tagline: 'Public key + private key', body: <p>A key pair: what the public key locks, only the private key unlocks, and what the private key signs, anyone can verify with the public key (RSA, ECDSA, Ed25519). Slow, so TLS uses it only during the handshake: for key exchange and signatures.</p> },
  { title: 'Hash functions', tagline: 'Fingerprints of data', body: <p>SHA-256 turns any data into a fixed 32-byte fingerprint. Change one bit and the fingerprint changes completely. Used to sign the handshake transcript and derive keys.</p> },
  { title: 'Digital signatures', tagline: 'Proof of who wrote it', body: <p>Hash the data, then transform the hash with a private key. Anyone with the public key can check it. CAs sign certificates this way; servers sign the handshake (CertificateVerify).</p> },
  { title: 'AEAD', tagline: 'Encrypt + tamper-proof in one', body: <p>Modern ciphers (AES-GCM, ChaCha20-Poly1305) produce ciphertext plus a 16-byte authentication tag. Flip a single bit and decryption fails, which is exactly what happened in the eavesdropper demo when the attacker tampered.</p> },
  { title: 'Forward secrecy', tagline: 'Stolen key can’t unlock the past', body: <p>Because every connection uses fresh, throw-away (ephemeral) Diffie–Hellman keys, stealing the server’s long-term private key next year won’t decrypt traffic someone recorded today. Mandatory in TLS 1.3.</p> },
  { title: 'SNI and ECH', tagline: 'Which site you asked for', body: <p>Server Name Indication puts the site name in the ClientHello so one IP can host many HTTPS sites. It’s plain text, so it leaks which site you visit. Encrypted Client Hello (ECH) hides it using a key published in DNS (the HTTPS record).</p> },
  { title: 'ALPN', tagline: 'Pick HTTP/2 inside the handshake', body: <p>Application-Layer Protocol Negotiation: the client lists <code>h2, http/1.1</code>, the server picks one. That’s how HTTP/2 gets switched on without an extra round trip. (See the next lesson.)</p> },
  { title: 'HSTS', tagline: 'Never use plain http again', body: <p>The header <code>Strict-Transport-Security</code> tells the browser to always use HTTPS for this site, so an attacker can’t downgrade you to <code>http://</code> on public Wi-Fi.</p> },
  { title: 'mTLS', tagline: 'Client shows ID too', body: <p>In mutual TLS the client also presents a certificate. Common between microservices and in banking APIs, rare for normal websites (which use passwords or tokens instead).</p> },
  { title: 'Short-lived certificates', tagline: 'Renew often, automatically', body: <p>Certificates expire on purpose. Free CAs like Let’s Encrypt issue them automatically via the ACME protocol. Industry rules are cutting maximum lifetimes step by step (to 47 days by 2029), so automation is a must.</p> },
  { title: 'Post-quantum key exchange', tagline: 'Future-proofing today', body: <p>A large future quantum computer could break today’s elliptic-curve key exchange, and attackers could record traffic now to decrypt later. Browsers and big sites already use a hybrid key share, X25519MLKEM768, that combines classic X25519 with the post-quantum ML-KEM.</p> },
];

export const quiz = [
  { q: 'Which three guarantees does TLS give you?', options: ['Speed, compression, caching', 'Confidentiality, integrity, authentication', 'Reliability, ordering, flow control', 'Anonymity, deniability, speed'], answer: 1, why: 'Nobody can read it, nobody can change it unnoticed, and you know who you’re talking to. (Reliability and ordering are TCP’s job.)' },
  { q: 'Why does TLS use both public-key and symmetric encryption?', options: ['For double security', 'Public-key crypto safely agrees on a secret; fast symmetric crypto then encrypts the data', 'Symmetric is for the server, public-key is for the client', 'Older browsers need one, newer browsers the other'], answer: 1, why: 'Public-key operations are slow but solve key distribution. Once both sides share a secret, AES/ChaCha20 does the heavy lifting.' },
  { q: 'How many round trips does a full TLS 1.3 handshake take?', options: ['0', '1', '2', '3'], answer: 1, why: 'The client sends its key share in ClientHello, so one round trip is enough. TLS 1.2 needed two; resumption with 0-RTT can send data in the first flight.' },
  { q: 'An attacker copies a site’s certificate onto their own server. What stops them?', options: ['Certificates are secret', 'They can’t create the CertificateVerify signature without the private key', 'The browser checks the server’s IP address', 'Nothing'], answer: 1, why: 'Certificates are public. Proving possession of the matching private key is what authenticates the server.' },
  { q: 'What can someone on your café Wi-Fi still learn about your HTTPS traffic?', options: ['Your passwords', 'The full URLs and page content', 'The server’s IP, usually the site name (SNI), timing and data sizes', 'Nothing at all'], answer: 2, why: 'TLS hides content, not metadata. ECH and DoH can hide the site name too.' },
  { q: 'Why is 0-RTT data only allowed for requests like GET?', options: ['It’s unencrypted', 'It can be replayed by an attacker', 'It’s too slow', 'Servers can’t read it'], answer: 1, why: 'Early data is encrypted but can be captured and re-sent. Repeating a GET is harmless; repeating a payment is not.' },
];

export default function Tls() {
  return (
    <article>
      <LessonHeader
        num={3}
        title="TLS"
        oneLiner="The S in HTTPS. TLS wraps any connection in a sealed, tamper-proof tunnel, and proves the server really is who it claims to be."
        builds={[{ id: 'tcp-udp', label: 'TCP vs UDP' }, { id: 'dns', label: 'DNS' }]}
      />

      <Section title="The problem: everyone in between can read and change your data" intro={
        <>
          <p>Your packets pass through your Wi-Fi router, your ISP, and several other networks. Without encryption, any of them can read everything, and worse, <strong>change</strong> it. Try both modes, and turn on tampering.</p>
        </>
      }>
        <EavesdropSim />
        <div className="three-goals">
          <div><strong style={{ color: V }}>Confidentiality</strong><span>Nobody else can read it (encryption)</span></div>
          <div><strong style={{ color: V }}>Integrity</strong><span>Nobody can change it without being caught (authentication tags)</span></div>
          <div><strong style={{ color: V }}>Authentication</strong><span>You know you’re talking to the real server (certificates)</span></div>
        </div>
      </Section>

      <Section title="The puzzle: agree on a secret key in public" intro={
        <>
          <p>Fast encryption needs both sides to share one secret key, but every message you send can be read by the eavesdropper. How do you agree on a secret while everyone listens? The answer is <strong>Diffie–Hellman key exchange</strong>, easiest to understand with paint.</p>
        </>
      }>
        <PaintMixing />
        <Analogy title="Why it works" icon="🎨">
          <p>Mixing paint is easy; un-mixing it is practically impossible. In maths, computing g<sup>a</sup> mod p is easy, but recovering <em>a</em> from the result (the “discrete logarithm”) is infeasibly hard for huge numbers. That one-way street is what keeps your keys secret.</p>
        </Analogy>
      </Section>

      <Section title="The TLS handshake" intro={<p>Now put it together. Compare the modern TLS 1.3 handshake with TLS 1.2, then see how a returning visitor can skip the wait entirely.</p>}>
        <SequencePlayer lanes={lanes} scenarios={[tls13, tls12, resume]} accent={V} />
      </Section>

      <Section title="Certificates: proving who you are" intro={
        <>
          <p>Diffie–Hellman alone has a hole: you could be doing a perfect key exchange with an <em>impostor</em>. Certificates fix that. A Certificate Authority (CA) that your device already trusts vouches, with its signature, that this public key belongs to <code>shop.example</code>.</p>
          <p>Pick a scenario and verify it the way a browser does.</p>
        </>
      }>
        <CertChain />
      </Section>

      <Section title="Reading a cipher suite" intro={<p>Click each part of the name.</p>}>
        <CipherSuite />
      </Section>

      <Section title="Concepts to click through">
        <ConceptGrid items={concepts} accent={V} />
      </Section>

      <Section title="TLS 1.2 vs TLS 1.3">
        <CompareTable
          columns={['', 'TLS 1.2 (2008)', 'TLS 1.3 (2018)']}
          colors={[null, 'var(--ink-2)', V]}
          rows={[
            ['Full handshake', '2 round trips', '1 round trip'],
            ['Resumption', '1 round trip', '0-RTT possible (with replay caveat)'],
            ['Key exchange', 'RSA or (EC)DHE: forward secrecy optional', '(EC)DHE only: forward secrecy always'],
            ['Cipher suites', 'Hundreds defined, many weak', '5, all AEAD'],
            ['Certificate visible to observers?', 'Yes', 'No (encrypted)'],
            ['Removed', '—', 'RC4, 3DES, CBC modes, SHA-1 signatures, compression, renegotiation'],
          ]}
        />
      </Section>

      <Section title="Try it yourself">
        <div className="two-col">
          <Terminal
            command="curl -vI https://shop.example"
            output={`* Connected to shop.example (203.0.113.10) port 443
* ALPN: curl offers h2,http/1.1
* TLSv1.3 (OUT), TLS handshake, Client hello (1):
* TLSv1.3 (IN), TLS handshake, Server hello (2):
* TLSv1.3 (IN), TLS handshake, Encrypted Extensions (8):
* TLSv1.3 (IN), TLS handshake, Certificate (11):
* TLSv1.3 (IN), TLS handshake, CERT verify (15):
* TLSv1.3 (IN), TLS handshake, Finished (20):
* TLSv1.3 (OUT), TLS handshake, Finished (20):
* SSL connection using TLSv1.3 / TLS_AES_128_GCM_SHA256 / X25519 / id-ecPublicKey
* ALPN: server accepted h2
* Server certificate:
*  subject: CN=shop.example
*  expire date: Feb 28 23:59:59 2027 GMT
*  subjectAltName: host "shop.example" matched cert's "shop.example"
*  issuer: C=US; O=Example CA; CN=Example Intermediate CA R7
*  SSL certificate verify ok.
> HEAD / HTTP/2
< HTTP/2 200`}
            note="Every handshake message from the animation, in order. Try it on any real site. The exact lines vary with your curl version."
          />
          <Terminal
            command="openssl s_client -connect shop.example:443 -servername shop.example"
            output={`CONNECTED(00000003)
depth=2 CN = Example Root CA X1
verify return:1
depth=1 CN = Example Intermediate CA R7
verify return:1
depth=0 CN = shop.example
verify return:1
---
Certificate chain
 0 s:CN = shop.example
   i:CN = Example Intermediate CA R7
 1 s:CN = Example Intermediate CA R7
   i:CN = Example Root CA X1
---
New, TLSv1.3, Cipher is TLS_AES_128_GCM_SHA256
Server public key is 256 bit
ALPN protocol: h2
Verify return code: 0 (ok)`}
            note="Shows the certificate chain (depth 0 = leaf, 2 = root) exactly like the certificate demo. (Sample output with example names.)"
          />
        </div>
      </Section>

      <Section title="Myths to bust">
        <MythList
          items={[
            { myth: 'The padlock means the website is safe and trustworthy.', truth: 'It only means the connection is encrypted and the certificate matches the domain name. Phishing sites get free certificates too. Always check the name itself.' },
            { myth: 'HTTPS hides which websites I visit.', truth: 'The server’s IP is always visible, and the site name usually is too (via SNI and plain DNS). Only the page content, path and data are hidden, unless ECH and encrypted DNS are used.' },
            { myth: 'We need an “SSL certificate” for SSL.', truth: 'SSL was retired years ago because it had serious flaws; everything today is TLS. The name stuck in marketing. Certificates work the same way for both.' },
            { myth: 'Encryption makes websites noticeably slower.', truth: 'With TLS 1.3 (1 round trip, or 0 on resumption) and AES instructions in every modern CPU, the cost is tiny. HTTPS sites are often faster, because browsers only enable HTTP/2 and HTTP/3 over TLS.' },
          ]}
        />
      </Section>

      <Section title="Quick quiz">
        <Quiz questions={quiz} accent={V} />
      </Section>
    </article>
  );
}
