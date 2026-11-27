// The lesson route. Order = suggested learning order.
export const TOPICS = [
  { id: 'home', num: 0, title: 'The Big Picture', short: 'How every piece fits together', color: 'var(--ink)' },
  { id: 'tcp-udp', num: 1, title: 'TCP vs UDP', short: 'Reliable stream vs fast datagrams', color: 'var(--tcp)' },
  { id: 'dns', num: 2, title: 'DNS', short: 'Turning names into addresses', color: 'var(--dns)' },
  { id: 'tls', num: 3, title: 'TLS', short: 'Encryption, integrity, identity', color: 'var(--tls)' },
  { id: 'http', num: 4, title: 'HTTP/2 & HTTP/3', short: 'Multiplexing, QUIC, fewer round trips', color: 'var(--http)' },
  { id: 'websockets', num: 5, title: 'WebSockets', short: 'Two-way, real-time connections', color: 'var(--ws)' },
  { id: 'revise', num: 6, title: 'Revise & Test', short: 'Cheat sheet, flashcards, full quiz', color: 'var(--ink)' },
];

export const topicById = Object.fromEntries(TOPICS.map((t) => [t.id, t]));
