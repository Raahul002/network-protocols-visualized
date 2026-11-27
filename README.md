# Packets, Explained

Animated, clickable lessons on **TCP vs UDP, DNS, TLS, HTTP/2 & HTTP/3, and WebSockets**, explained from scratch.

Every lesson has step-by-step flow diagrams you can play, pause and click, live simulations (packet loss, caching, encryption, multiplexing, real-time messaging), clickable packet headers, myth cards, and a quiz. A final page has a printable cheat sheet, flashcards and a 30-question mixed test.

## Run it

You need **Node.js 18 or newer** ([nodejs.org](https://nodejs.org)). Check with `node -v`.

```bash
npm i
npm run dev
```

The app opens in your browser at http://localhost:5173. Everything runs locally; no internet connection or backend is needed after `npm i`.

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the app (opens the browser automatically) |
| `npm run present` | Same, but reachable from other devices on your Wi-Fi. Vite prints the network URL. |
| `npm run build` | Build a static site into `dist/` (host it anywhere, e.g. GitHub Pages, Netlify) |
| `npm run preview` | Preview the built site |

## The lessons

| # | Lesson | Highlights |
| --- | --- | --- |
| 0 | The Big Picture | Full page-load journey (DNS → TCP → TLS → HTTP → WebSocket), protocol stack explorer, encapsulation (“wrapping”) animation, key vocabulary |
| 1 | TCP vs UDP | Side-by-side packet race with adjustable loss (ACKs, sliding window, buffering, fast retransmit), handshake/teardown flows, clickable TCP & UDP headers, live congestion-control chart, “which would you choose?” game |
| 2 | DNS | Domain-name breakdown for any name, 6-machine lookup flow (cold cache, warm cache, NXDOMAIN), TTL and “propagation” simulator, record types, DNS header, DoH/DoT/DNSSEC comparison |
| 3 | TLS | Café Wi-Fi eavesdropper (HTTP vs HTTPS, with tampering), Diffie–Hellman paint mixing + real modular maths, TLS 1.3 / 1.2 / 0-RTT handshakes, certificate-chain verifier you can break, cipher-suite decoder |
| 4 | HTTP/2 & HTTP/3 | Clickable HTTP message anatomy, page-load race HTTP/1.1 vs HTTP/2 vs HTTP/3 with packet loss (head-of-line blocking), round-trip calculator, HTTP/2 frames, HPACK compression, QUIC connection migration |
| 5 | WebSockets | Polling vs long polling vs SSE vs WebSocket timeline, upgrade flow, real Sec-WebSocket-Accept calculator (SHA-1), byte-level frame builder, group chat with broadcast, heartbeats and reconnection |
| 6 | Revise & Test | Printable cheat sheet, ports & round-trip tables, flashcards, mixed final test |

## Tips

- **Flow diagrams:** click a diagram, then use **→ / ←** to step, **Space** to play or pause, and **R** to restart. Click any arrow to jump to it. Guess the next message before pressing →.
- **Text size and theme:** buttons at the bottom of the sidebar (Paper = light, Blueprint = dark).
- Progress (visited lessons), theme and text size are remembered in the browser.

## Project structure

```
src/
  App.jsx                 layout, sidebar route map, theme, routing (#/tcp-udp etc.)
  styles.css              all styling (design tokens at the top: colours per protocol)
  components/
    SequencePlayer.jsx    reusable step-by-step ladder diagram (used in every lesson)
    HeaderDiagram.jsx     clickable RFC-style packet header
    ConceptGrid.jsx       clickable concept tiles
    Quiz.jsx, Terminal.jsx, ui.jsx (sections, callouts, tables, myths, code blocks)
  sims/                   the interactive simulations, one file per lesson
  topics/                 lesson pages: the text, flow steps, quizzes
  lib/                    small helpers (animation hooks, SHA-1, storage)
```

### Editing content

- Lesson text, flow-diagram steps and quiz questions live in `src/topics/*.jsx` as plain arrays and objects. A flow step looks like:

  ```js
  { from: 'c', to: 's', label: 'SYN seq=1000', title: 'Client says hello', text: <p>…</p>,
    fields: [['Flags', 'SYN']], states: { c: 'SYN_SENT' }, lost: false, encrypted: false }
  ```

- Colours for each protocol are CSS variables at the top of `src/styles.css` (`--tcp`, `--udp`, `--dns`, `--tls`, `--http`, `--ws`).

## Notes

- Simulations are deliberately slowed down and simplified so the ideas are visible. Real networks are thousands of times faster, and real TCP/QUIC algorithms have more detail.
- IP addresses and names like `shop.example`, `203.0.113.10` and `198.51.100.53` are reserved documentation examples. Terminal outputs are realistic samples; run the same commands yourself to see live results.
- Built with React 18, Vite 6, Framer Motion and Lucide icons. Fonts (IBM Plex) are bundled, so it works offline.
