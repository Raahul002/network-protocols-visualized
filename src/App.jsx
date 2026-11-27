import { useEffect, useState } from 'react';
import { Moon, Sun, Minus, Plus, Check, Menu, X } from 'lucide-react';
import { TOPICS, topicById } from './data/topics.js';
import { load, save } from './lib/storage.js';
import Home from './topics/Home.jsx';
import TcpUdp from './topics/TcpUdp.jsx';
import Dns from './topics/Dns.jsx';
import Tls from './topics/Tls.jsx';
import Http from './topics/Http.jsx';
import WebSockets from './topics/WebSockets.jsx';
import Revise from './topics/Revise.jsx';

const PAGES = { home: Home, 'tcp-udp': TcpUdp, dns: Dns, tls: Tls, http: Http, websockets: WebSockets, revise: Revise };
const SIZES = [93.75, 100, 112.5, 125, 137.5];

function currentRoute() {
  const id = window.location.hash.replace(/^#\/?/, '').split('?')[0];
  return PAGES[id] ? id : 'home';
}

export default function App() {
  const [route, setRoute] = useState(currentRoute);
  const [theme, setTheme] = useState(() => load('npv-theme', 'light'));
  const [size, setSize] = useState(() => load('npv-size', 1));
  const [visited, setVisited] = useState(() => load('npv-visited', ['home']));
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const onHash = () => {
      setRoute(currentRoute());
      setMenuOpen(false);
      window.scrollTo({ top: 0 });
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    save('npv-theme', theme);
  }, [theme]);

  useEffect(() => {
    document.documentElement.style.fontSize = `${SIZES[size]}%`;
    save('npv-size', size);
  }, [size]);

  useEffect(() => {
    const t = topicById[route];
    document.title = route === 'home' ? 'Packets, Explained — animated networking lessons' : `${t.title} — Packets, Explained`;
    setVisited((v) => {
      if (v.includes(route)) return v;
      const next = [...v, route];
      save('npv-visited', next);
      return next;
    });
  }, [route]);

  const Page = PAGES[route];
  const topic = topicById[route];
  const idx = TOPICS.findIndex((t) => t.id === route);
  const prev = TOPICS[idx - 1];
  const next = TOPICS[idx + 1];

  return (
    <div className="app">
      <a className="skip" href="#main">Skip to lesson</a>
      <aside className={`sidebar ${menuOpen ? 'open' : ''}`} aria-label="Lessons">
        <div className="brand">
          <a href="#/home" className="brand-mark" aria-label="Packets, Explained home">
            <svg viewBox="0 0 40 40" width="34" height="34" aria-hidden="true">
              <path d="M8 12 L32 12 L20 31 Z" fill="none" stroke="currentColor" strokeWidth="2" />
              <circle cx="8" cy="12" r="4.5" fill="var(--tcp)" />
              <circle cx="32" cy="12" r="4.5" fill="var(--udp)" />
              <circle cx="20" cy="31" r="4.5" fill="var(--dns)" />
            </svg>
            <span>
              <strong>Packets, Explained</strong>
              <small>Networking you can watch</small>
            </span>
          </a>
          <button className="icon-btn menu-toggle" onClick={() => setMenuOpen((o) => !o)} aria-label="Toggle lesson menu">
            {menuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>

        <nav className="route" aria-label="Lesson route">
          <ol>
            {TOPICS.map((t) => {
              const active = t.id === route;
              const seen = visited.includes(t.id);
              return (
                <li key={t.id} className={`station ${active ? 'active' : ''} ${seen ? 'seen' : ''}`} style={{ '--st': t.color }}>
                  <a href={`#/${t.id}`} aria-current={active ? 'page' : undefined}>
                    <span className="dot" aria-hidden="true">
                      {seen && !active ? <Check size={11} strokeWidth={3} /> : t.num}
                    </span>
                    <span className="st-text">
                      <span className="st-title">{t.title}</span>
                      <span className="st-short">{t.short}</span>
                    </span>
                  </a>
                </li>
              );
            })}
          </ol>
        </nav>

        <div className="side-tools">
          <button className="tool" onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}>
            {theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}
            {theme === 'light' ? 'Blueprint (dark)' : 'Paper (light)'}
          </button>
          <div className="size-tool" role="group" aria-label="Text size">
            <button className="icon-btn" onClick={() => setSize((s) => Math.max(0, s - 1))} aria-label="Smaller text" disabled={size === 0}>
              <Minus size={15} />
            </button>
            <span>Text size</span>
            <button className="icon-btn" onClick={() => setSize((s) => Math.min(SIZES.length - 1, s + 1))} aria-label="Larger text" disabled={size === SIZES.length - 1}>
              <Plus size={15} />
            </button>
          </div>
          <p className="side-hint">Tip: click a flow diagram, then use ← → arrow keys to step through it.</p>
        </div>
      </aside>

      <main id="main" className="main" style={{ '--accent': topic.color === 'var(--ink)' ? 'var(--tcp)' : topic.color }}>
        <Page key={route} />
        <nav className="pager" aria-label="Next and previous lesson">
          {prev ? (
            <a href={`#/${prev.id}`} className="pager-link prev" style={{ '--st': prev.color }}>
              <small>Previous</small>
              <span>{prev.title}</span>
            </a>
          ) : <span />}
          {next ? (
            <a href={`#/${next.id}`} className="pager-link next" style={{ '--st': next.color }}>
              <small>Next lesson</small>
              <span>{next.title}</span>
            </a>
          ) : <span />}
        </nav>
        <footer className="foot">
          Built for learning. Timings in the simulations are slowed down and simplified so the ideas are visible; real networks are much faster.
        </footer>
      </main>
    </div>
  );
}
