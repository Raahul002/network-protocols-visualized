import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Play, Search, RefreshCw, User, Database, Server } from 'lucide-react';
import { useInterval } from '../lib/hooks.js';

/* ------------------------------------------------------------------ */
/* Domain name breakdown: read a name right to left                     */
/* ------------------------------------------------------------------ */
const SUFFIXES = new Set(['co.in', 'ac.in', 'gov.in', 'org.in', 'net.in', 'edu.in', 'res.in', 'nic.in', 'co.uk', 'ac.uk', 'org.uk', 'gov.uk', 'com.au', 'co.jp', 'com.br']);
const TLD_RUN = {
  com: 'Verisign', net: 'Verisign', org: 'Public Interest Registry', in: 'NIXI (National Internet Exchange of India)', io: 'Identity Digital', dev: 'Google Registry', app: 'Google Registry', uk: 'Nominet', edu: 'EDUCAUSE', gov: 'the US government (CISA)', ai: 'Anguilla’s registry',
};
const LEVEL_COLORS = ['var(--ink)', 'var(--dns)', 'var(--tcp)', 'var(--tls)', 'var(--http)', 'var(--udp)', 'var(--ws)'];
const PRESETS = ['www.google.com', 'mail.iitb.ac.in', 'api.github.com', 'en.wikipedia.org', 'docs.python.org'];

function analyse(name) {
  const clean = name.trim().toLowerCase().replace(/^https?:\/\//, '').split('/')[0].replace(/\.$/, '');
  const labels = clean.split('.').filter(Boolean);
  const levels = [{ zone: '.', label: '.', kind: 'Root zone', who: 'Root name servers: 13 named identities (a.root-servers.net … m.root-servers.net), copied to well over a thousand locations worldwide via anycast.', knows: labels.length ? `which servers run .${labels[labels.length - 1]}` : '' }];
  let registeredFound = false;
  for (let i = labels.length - 1; i >= 0; i--) {
    const zone = labels.slice(i).join('.');
    const depth = labels.length - i;
    let kind;
    let who;
    if (depth === 1) {
      kind = 'Top-level domain (TLD)';
      who = `TLD servers for .${zone}, run by ${TLD_RUN[zone] || 'a TLD registry'}.`;
    } else if (!registeredFound && SUFFIXES.has(zone)) {
      kind = 'Public suffix (managed by the registry)';
      who = `Still run by the .${labels[labels.length - 1]} registry. People register names under ${zone}, not ${zone} itself.`;
    } else if (!registeredFound) {
      registeredFound = true;
      kind = 'Registered domain';
      who = `The domain owner’s authoritative name servers (set at the registrar). They hold the actual records for ${zone} and its subdomains.`;
    } else {
      kind = 'Subdomain / host name';
      who = 'Usually answered by the same authoritative servers as its parent (unless delegated). This is where the final A/AAAA record lives.';
    }
    const next = i > 0 ? labels.slice(i - 1).join('.') : null;
    levels.push({ zone, label: labels[i], kind, who, knows: next ? `where to find ${next}` : 'the final answer (the IP address)' });
  }
  return { labels, levels, clean };
}

export function DomainBreakdown() {
  const [name, setName] = useState('mail.iitb.ac.in');
  const [active, setActive] = useState(-1);
  const [playing, setPlaying] = useState(false);
  const { labels, levels, clean } = analyse(name || 'example.com');

  useEffect(() => {
    if (!playing) return undefined;
    if (active >= levels.length - 1) {
      setPlaying(false);
      return undefined;
    }
    const t = setTimeout(() => setActive((a) => a + 1), 1100);
    return () => clearTimeout(t);
  }, [playing, active, levels.length]);

  return (
    <div className="domain">
      <div className="row">
        <label className="label-field" style={{ flex: '1 1 260px' }}>
          Type any domain name
          <input type="text" value={name} onChange={(e) => { setName(e.target.value); setActive(-1); setPlaying(false); }} spellCheck={false} />
        </label>
        <div className="row domain-presets">
          {PRESETS.map((p) => (
            <button key={p} className="chip clickable" style={{ '--chip': 'var(--dns)' }} onClick={() => { setName(p); setActive(-1); setPlaying(false); }}>
              {p}
            </button>
          ))}
        </div>
      </div>

      <div className="domain-big" aria-label={`${clean} with its hidden trailing dot`}>
        {labels.map((l, i) => {
          const lvl = labels.length - i;
          return (
            <span key={i}>
              <span className={`dl ${active === lvl ? 'on' : ''}`} style={{ '--dl': LEVEL_COLORS[lvl % LEVEL_COLORS.length] }}>{l}</span>
              <span className="dot-sep">.</span>
            </span>
          );
        })}
        <span className={`dl root ${active === 0 ? 'on' : ''}`} style={{ '--dl': LEVEL_COLORS[0] }} title="The root: an invisible trailing dot">(root)</span>
      </div>
      <p className="small muted" style={{ marginTop: 0 }}>Every name secretly ends with a dot: the root. DNS reads names <strong>right to left</strong>, from most general to most specific.</p>

      <div className="row">
        <button className="btn primary" onClick={() => { setActive(-1); setTimeout(() => { setActive(0); setPlaying(true); }, 50); }}>
          <Play size={15} /> Walk down the tree
        </button>
        <span className="small muted">or click any level</span>
      </div>

      <ol className="dtree">
        {levels.map((lv, i) => (
          <li key={lv.zone} style={{ '--depth': i, '--dl': LEVEL_COLORS[i % LEVEL_COLORS.length] }} className={`${active === i ? 'on' : ''} ${active > i ? 'past' : ''}`}>
            <button onClick={() => { setPlaying(false); setActive(i); }}>
              <span className="dtree-zone mono">{lv.zone === '.' ? '.' : `${lv.zone}.`}</span>
              <span className="dtree-kind">{lv.kind}</span>
            </button>
            {active === i && (
              <motion.div className="dtree-info" initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }}>
                <p>{lv.who}</p>
                <p>
                  <strong>Knows:</strong> {lv.knows}.
                </p>
              </motion.div>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* TTL and caching: why DNS changes "take time to propagate"          */
/* ------------------------------------------------------------------ */
const IPS = ['203.0.113.10', '203.0.113.77', '198.51.100.25', '192.0.2.44'];

export function TtlSim() {
  const [ttl, setTtl] = useState(30);
  const [authIp, setAuthIp] = useState(IPS[0]);
  const [cache, setCache] = useState(null);
  const [now, setNow] = useState(() => Date.now());
  const [anim, setAnim] = useState(null);
  const [log, setLog] = useState([]);
  const start = useRef(Date.now());
  const authRef = useRef(authIp);
  authRef.current = authIp;

  useInterval(() => setNow(Date.now()), 200);

  const t = (ms) => `${Math.floor((ms - start.current) / 1000)}s`;
  const valid = cache && cache.expires > now;
  const remaining = valid ? Math.ceil((cache.expires - now) / 1000) : 0;
  const stale = valid && cache.ip !== authIp;

  const addLog = (e) => setLog((l) => [e, ...l].slice(0, 6));

  const lookup = () => {
    if (anim) return;
    const hit = cache && cache.expires > Date.now();
    const path = hit ? ['user', 'res', 'user'] : ['user', 'res', 'auth', 'res', 'user'];
    let i = 0;
    setAnim({ path, i, hit });
    const id = setInterval(() => {
      i += 1;
      if (i >= path.length) {
        clearInterval(id);
        setAnim(null);
        const nowMs = Date.now();
        if (hit) {
          addLog({ at: nowMs, hit: true, ip: cache.ip, stale: cache.ip !== authRef.current });
        } else {
          const ip = authRef.current;
          setCache({ ip, expires: nowMs + ttl * 1000 });
          addLog({ at: nowMs, hit: false, ip, stale: false });
        }
        return;
      }
      setAnim({ path, i, hit });
    }, hit ? 260 : 380);
  };

  const changeIp = () => {
    const next = IPS[(IPS.indexOf(authIp) + 1) % IPS.length];
    setAuthIp(next);
    addLog({ at: Date.now(), admin: true, ip: next });
  };

  const activeNode = anim ? anim.path[anim.i] : null;

  return (
    <div className="ttl">
      <div className="row" style={{ marginBottom: '1rem' }}>
        <button className="btn primary" onClick={lookup} disabled={!!anim}>
          <Search size={15} /> Look up shop.example
        </button>
        <button className="btn" onClick={changeIp}>
          <RefreshCw size={15} /> Move the site to a new IP
        </button>
        <span className="spacer" />
        <label className="slider-field">
          TTL
          <select value={ttl} onChange={(e) => setTtl(Number(e.target.value))}>
            <option value={10}>10 seconds</option>
            <option value={30}>30 seconds</option>
            <option value={60}>60 seconds</option>
          </select>
        </label>
        <button className="btn small" onClick={() => setCache(null)}>Flush cache</button>
      </div>

      <div className="ttl-nodes">
        <div className={`ttl-node ${activeNode === 'user' ? 'on' : ''}`}>
          <User size={22} />
          <strong>You</strong>
          <span className="small muted">browser</span>
        </div>
        <div className={`ttl-link ${anim && ['user', 'res'].includes(activeNode) ? 'busy' : ''}`} />
        <div className={`ttl-node wide ${activeNode === 'res' ? 'on' : ''} ${stale ? 'stale' : ''}`}>
          <Database size={22} />
          <strong>Resolver cache</strong>
          {valid ? (
            <>
              <span className="mono">shop.example → {cache.ip}</span>
              <div className="ttl-bar" aria-label={`${remaining} seconds left`}>
                <span style={{ width: `${Math.min(100, ((cache.expires - now) / (ttl * 1000)) * 100)}%` }} />
              </div>
              <span className="small">expires in {remaining}s {stale && <b className="bad">(stale: the real IP changed!)</b>}</span>
            </>
          ) : (
            <span className="small muted">{cache ? 'expired, will ask again' : 'empty'}</span>
          )}
        </div>
        <div className={`ttl-link ${anim && !anim.hit && ['res', 'auth'].includes(activeNode) ? 'busy' : ''}`} />
        <div className={`ttl-node ${activeNode === 'auth' ? 'on' : ''}`}>
          <Server size={22} />
          <strong>Authoritative</strong>
          <span className="mono small">A {authIp}</span>
          <span className="small muted">TTL {ttl}s</span>
        </div>
      </div>

      <div className="log ttl-log">
        {log.length === 0 && <div className="muted">Press “Look up” a few times, then move the site and keep looking up.</div>}
        {log.map((e, i) => (
          <div key={i} className={e.admin ? 'warn' : e.stale ? 'bad' : e.hit ? 'ok' : ''}>
            {t(e.at)}{' '}
            {e.admin
              ? `Site owner changed the record to ${e.ip}`
              : e.hit
                ? `CACHE HIT → ${e.ip} (~1 ms)${e.stale ? '  ⚠ outdated answer, users still go to the old server' : ''}`
                : `CACHE MISS → asked authoritative → ${e.ip} (~80 ms), cached for ${ttl}s`}
          </div>
        ))}
      </div>
    </div>
  );
}
