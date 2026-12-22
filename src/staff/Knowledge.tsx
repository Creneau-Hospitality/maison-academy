// Staff app · Knowledge centre (David, 22 December 2026).
// Every signed-in staff member can read the published pages and files, and study
// the live cards by topic. A copy of what was opened stays on the phone for low signal.
// Copyright © 2026 Creneau Hospitality. All rights reserved.
import { useEffect, useMemo, useState } from 'react';
import { navigate } from '../lib/router';
import { fileKind, fileSize, RichText } from '../lib/richtext';
import { NeedLogin, Offline, rpc, staffDb, store, type StaffCard } from './api';

export interface KbItem {
  id: string; section_id: string; kind: 'page' | 'file'; title: string; summary: string;
  file_path: string | null; file_name: string | null; file_type: string | null; file_bytes: number | null;
  updated_at: string; version: number; body?: string; section?: string; status?: string;
}
export interface KbSection {
  id: string; name: string; intro: string; items: KbItem[]; units: { id: string; name: string; cards: number }[];
}
interface UnitCards { unit: { id: string; name: string; section: string | null; section_id: string | null }; cards: StaffCard[] }
interface Found { items: (KbItem & { section: string })[]; cards: { id: string; unit_id: string; unit: string; prompt: string }[] }

// Load from the server, keep a copy on the phone, fall back to the copy offline.
function useCached<T>(key: string, fn: string, args: Record<string, unknown> | undefined, onNeedLogin: () => void) {
  const [data, setData] = useState<T | null>(store.get<T | null>(key, null));
  const [state, setState] = useState<'loading' | 'ok' | 'offline' | 'gone'>('loading');
  const [msg, setMsg] = useState('');
  const argKey = JSON.stringify(args ?? {});
  useEffect(() => {
    let live = true;
    setData(store.get<T | null>(key, null)); setState('loading');
    rpc<T>(fn, args).then((x) => { if (!live) return; setData(x); setState('ok'); store.set(key, x); })
      .catch((e) => {
        if (!live) return;
        if (e instanceof NeedLogin) onNeedLogin();
        else if (e instanceof Offline || /fetch|network/i.test(String(e?.message))) setState('offline');
        else { setState('gone'); setMsg(e?.message ?? ''); store.del(key); setData(null); }
      });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, fn, argKey, onNeedLogin]);
  return { data, state, msg };
}

function Shell({ title, back, children }: { title: string; back: string; children: React.ReactNode }) {
  return (
    <div className="app kb">
      <div className="app-top"><button className="text" onClick={() => navigate(back)}>‹ {back === '/' ? 'Home' : 'Back'}</button><span className="label">{title}</span></div>
      {children}
    </div>
  );
}

const Waiting = ({ state, msg }: { state: string; msg?: string }) =>
  state === 'offline' ? <p className="note cream">You're offline. Connect to open this the first time.</p>
  : state === 'gone' ? <p className="note cream">{msg || "This isn't available any more."}</p>
  : <div className="loading">Loading…</div>;

const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const sectionLine = (s: KbSection) => {
  const cards = s.units.reduce((a, u) => a + u.cards, 0);
  const parts = [];
  if (s.items.length) parts.push(plural(s.items.length, 'guide'));
  if (cards) parts.push(plural(cards, 'card'));
  return parts.join(' · ') || 'Nothing here yet';
};

// --- Router -----------------------------------------------------------------------
export default function Knowledge({ route, onNeedLogin }: { route: string; onNeedLogin: () => void }) {
  const [, , kind, id] = route.split('/');            // /learn/<kind>/<id>
  if (kind === 's' && id) return <SectionPage id={decodeURIComponent(id)} onNeedLogin={onNeedLogin} />;
  if (kind === 'i' && id) return <ItemPage id={decodeURIComponent(id)} onNeedLogin={onNeedLogin} />;
  if (kind === 'u' && id) return <UnitPage id={decodeURIComponent(id)} onNeedLogin={onNeedLogin} />;
  return <IndexPage onNeedLogin={onNeedLogin} />;
}

// --- Home of the knowledge centre: categories and search ----------------------------
function IndexPage({ onNeedLogin }: { onNeedLogin: () => void }) {
  const { data, state, msg } = useCached<KbSection[]>('ma-kb-index', 'kb_index', undefined, onNeedLogin);
  const [q, setQ] = useState(() => new URLSearchParams(location.search).get('q') ?? '');
  const [found, setFound] = useState<Found | null>(null);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    const t = q.trim();
    history.replaceState(null, '', t ? `/learn?q=${encodeURIComponent(t)}` : '/learn');
    if (t.length < 2) { setFound(null); return; }
    setSearching(true);
    const timer = setTimeout(() => {
      rpc<Found>('kb_search', { p_q: t }).then(setFound)
        .catch((e) => {
          if (e instanceof NeedLogin) { onNeedLogin(); return; }
          // Offline: search the titles kept on the phone.
          const low = t.toLowerCase();
          const items = (data ?? []).flatMap((s) => s.items.filter((i) => (i.title + ' ' + i.summary).toLowerCase().includes(low)).map((i) => ({ ...i, section: s.name })));
          setFound({ items, cards: [] });
        })
        .finally(() => setSearching(false));
    }, 300);
    return () => clearTimeout(timer);
  }, [q, data, onNeedLogin]);

  return (
    <Shell title="Knowledge centre" back="/">
      <h1>Knowledge centre</h1>
      <p className="info">Everything we train on, by category. Read it, look things up on shift, study the cards.</p>
      <label className="field kb-search">
        <span className="label">Search</span>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="A dish, a step, an allergen…" enterKeyHint="search" />
      </label>

      {q.trim().length >= 2 ? (
        <SearchResults found={found} searching={searching} q={q.trim()} />
      ) : !data ? <Waiting state={state} msg={msg} /> : (
        <>
          {state === 'offline' && <p className="note cream">Offline: showing your last copy.</p>}
          <div className="kb-sections">
            {data.map((s) => (
              <button key={s.id} className="panel level-link kb-section" onClick={() => navigate(`/learn/s/${encodeURIComponent(s.id)}`)}>
                <span className="big">{s.name}</span>
                {s.intro && <span>{s.intro}</span>}
                <span className="info">{sectionLine(s)} ›</span>
              </button>
            ))}
          </div>
        </>
      )}
    </Shell>
  );
}

function SearchResults({ found, searching, q }: { found: Found | null; searching: boolean; q: string }) {
  if (!found) return <div className="loading">{searching ? 'Searching…' : ''}</div>;
  if (!found.items.length && !found.cards.length) return <p className="note cream">Nothing found for “{q}”. Try a shorter word.</p>;
  return (
    <div>
      {found.items.length > 0 && (
        <div className="panel">
          <h3>Guides</h3>
          <ul className="kb-list">
            {found.items.map((i) => (
              <li key={i.id}><button className="kb-row" onClick={() => navigate(`/learn/i/${i.id}`)}>
                <span>{i.title}</span><span className="info">{i.section}{i.kind === 'file' ? ` · ${fileKind(i.file_type)}` : ''}</span>
              </button></li>
            ))}
          </ul>
        </div>
      )}
      {found.cards.length > 0 && (
        <div className="panel">
          <h3>Cards</h3>
          <ul className="kb-list">
            {found.cards.map((c) => (
              <li key={c.id}><button className="kb-row" onClick={() => navigate(`/learn/u/${encodeURIComponent(c.unit_id)}#${encodeURIComponent(c.id)}`)}>
                <span>{c.prompt}</span><span className="info">{c.unit}</span>
              </button></li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

// --- One category ---------------------------------------------------------------------
function SectionPage({ id, onNeedLogin }: { id: string; onNeedLogin: () => void }) {
  const { data, state, msg } = useCached<KbSection[]>('ma-kb-index', 'kb_index', undefined, onNeedLogin);
  const s = data?.find((x) => x.id === id);
  if (!s) return <Shell title="Knowledge centre" back="/learn">{data && state !== 'loading' ? <p className="note cream">This category isn't available any more.</p> : <Waiting state={state} msg={msg} />}</Shell>;
  return (
    <Shell title="Knowledge centre" back="/learn">
      <h1>{s.name}</h1>
      {s.intro && <p>{s.intro}</p>}
      {state === 'offline' && <p className="note cream">Offline: showing your last copy.</p>}
      {s.items.length > 0 && (
        <div className="panel">
          <h3>Guides</h3>
          <ul className="kb-list">
            {s.items.map((i) => (
              <li key={i.id}><button className="kb-row" onClick={() => navigate(`/learn/i/${i.id}`)}>
                <span>{i.title}</span>
                <span className="info">{i.kind === 'file' ? `${fileKind(i.file_type)} · ${fileSize(i.file_bytes)}` : 'Page'}{i.summary ? ` · ${i.summary}` : ''}</span>
              </button></li>
            ))}
          </ul>
        </div>
      )}
      {s.units.length > 0 && (
        <div className="panel">
          <h3>Study the cards</h3>
          <p className="info">Questions with their answers and why they matter, by topic.</p>
          <ul className="kb-list">
            {s.units.map((u) => (
              <li key={u.id}><button className="kb-row" onClick={() => navigate(`/learn/u/${encodeURIComponent(u.id)}`)}>
                <span>{u.name}</span><span className="info">{plural(u.cards, 'card')}</span>
              </button></li>
            ))}
          </ul>
        </div>
      )}
      {!s.items.length && !s.units.length && <p className="note cream">Nothing here yet. Check back soon.</p>}
    </Shell>
  );
}

// --- A page or a file -----------------------------------------------------------------
function ItemPage({ id, onNeedLogin }: { id: string; onNeedLogin: () => void }) {
  const { data: it, state, msg } = useCached<KbItem>(`ma-kb-item-${id}`, 'kb_item', { p_id: id }, onNeedLogin);
  const back = it ? `/learn/s/${encodeURIComponent(it.section_id)}` : '/learn';
  return (
    <Shell title={it?.section ?? 'Knowledge centre'} back={back}>
      {!it ? <Waiting state={state} msg={msg} /> : (
        <article>
          <h1>{it.title}</h1>
          {it.summary && <p className="info">{it.summary}</p>}
          {state === 'offline' && <p className="note cream">Offline: showing your last copy.</p>}
          {it.kind === 'page' ? <RichText text={it.body ?? ''} /> : <FileView item={it} />}
          <p className="info kb-updated">Updated {new Date(it.updated_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}</p>
        </article>
      )}
    </Shell>
  );
}

export function FileView({ item, client = staffDb }: { item: KbItem; client?: typeof staffDb }) {
  const [url, setUrl] = useState<string | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    if (!item.file_path) return;
    client.storage.from('knowledge').createSignedUrl(item.file_path, 3600)
      .then(({ data, error }) => { if (error || !data) setErr(navigator.onLine === false ? "You're offline. Connect to open this file." : "Couldn't open the file just now. Try again in a minute."); else setUrl(data.signedUrl); });
  }, [item.file_path, client]);
  if (err) return <p className="note cream">{err}</p>;
  if (!url) return <div className="loading">Opening…</div>;
  const t = item.file_type ?? '';
  return (
    <div className="kb-file">
      {t.startsWith('image/') && <img src={url} alt={item.title} className="kb-photo" />}
      {t.startsWith('video/') && <video src={url} controls playsInline preload="metadata" className="kb-video" />}
      {t === 'application/pdf' && (
        <div className="panel">
          <p className="big">{item.file_name ?? 'PDF'}</p>
          <p className="info">PDF · {fileSize(item.file_bytes)}</p>
          <a className="btn wide" href={url} target="_blank" rel="noopener noreferrer">Open the PDF</a>
        </div>
      )}
    </div>
  );
}

// --- Cards of one topic, for studying ----------------------------------------------------
function UnitPage({ id, onNeedLogin }: { id: string; onNeedLogin: () => void }) {
  const { data, state, msg } = useCached<UnitCards>(`ma-kb-unit-${id}`, 'kb_unit_cards', { p_unit: id }, onNeedLogin);
  const [cover, setCover] = useState<boolean>(store.get('ma-kb-cover', false));
  const [shown, setShown] = useState<Record<string, boolean>>({});
  const target = useMemo(() => decodeURIComponent(location.hash.slice(1)), []);
  useEffect(() => {
    if (!data || !target) return;
    const el = document.getElementById('card-' + target);
    if (el) { el.scrollIntoView({ block: 'start' }); el.classList.add('kb-flash'); }
  }, [data, target]);
  const back = data?.unit.section_id ? `/learn/s/${encodeURIComponent(data.unit.section_id)}` : '/learn';
  const toggle = (v: boolean) => { setCover(v); setShown({}); store.set('ma-kb-cover', v); };
  return (
    <Shell title={data?.unit.section ?? 'Knowledge centre'} back={back}>
      {!data ? <Waiting state={state} msg={msg} /> : (
        <>
          <h1>{data.unit.name}</h1>
          <p className="info">{plural(data.cards.length, 'card')}{state === 'offline' ? ' · offline: your last copy' : ''}</p>
          <label className="check kb-cover">
            <input type="checkbox" checked={cover} onChange={(e) => toggle(e.target.checked)} />
            <span>Cover the answers, to test myself</span>
          </label>
          {data.cards.length === 0 && <p className="note cream">No cards here yet.</p>}
          <ol className="kb-cards">
            {data.cards.map((c) => (
              <li key={c.id} id={'card-' + c.id} className="panel kb-card">
                {c.media && <img className="card-img" src={c.media} alt="" loading="lazy" />}
                <p className="q small">{c.prompt}</p>
                {cover && !shown[c.id]
                  ? <button className="small outline" onClick={() => setShown({ ...shown, [c.id]: true })}>Show the answer</button>
                  : <StudyAnswer c={c} />}
              </li>
            ))}
          </ol>
        </>
      )}
    </Shell>
  );
}

function StudyAnswer({ c }: { c: StaffCard }) {
  return (
    <div className="kb-answer">
      <p className="label">{c.type === 'order' ? 'The order' : c.answer.length > 1 ? 'The answers' : 'The answer'}</p>
      {c.type === 'order'
        ? <ol className="answer-list">{c.answer.map((a) => <li key={a}>{a}</li>)}</ol>
        : <ul className="answer-list plain">{c.answer.map((a) => <li key={a}>{a}</li>)}</ul>}
      {c.explanation && <p>{c.explanation}</p>}
      {c.why_it_matters && <div className="why"><span className="label">Why it matters</span><p>{c.why_it_matters}</p></div>}
    </div>
  );
}
