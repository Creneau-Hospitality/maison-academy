// Staff app · Knowledge centre (David, 22 December 2026).
// Every signed-in staff member can read the published training material (pages and
// files) by category. Since 23 December it holds the training material only; the
// question cards stay in daily practice. Menu item templates (photo, description, selling
// points, pairings, upsell) since 23 December, in folders (Breakfast, Mains, Wines, Spirits…)
// since 23 December. A copy of what was opened stays on the phone.
// Copyright © 2026 Creneau Hospitality. All rights reserved.
import { useEffect, useState } from 'react';
import { navigate } from '../lib/router';
import { fileKind, fileSize, RichText } from '../lib/richtext';
import { ItemPhoto, MenuItemView, type ItemFields } from '../lib/menuitem';
import { NeedLogin, Offline, rpc, staffDb, store } from './api';

export interface KbItem {
  id: string; section_id: string; kind: 'page' | 'file' | 'item'; title: string; summary: string;
  file_path: string | null; file_name: string | null; file_type: string | null; file_bytes: number | null;
  updated_at: string; version: number; body?: string; section?: string; status?: string;
  folder?: string | null; group?: string | null; photo?: string | null; allergen_checked?: boolean; item?: ItemFields;
}
export interface KbSection { id: string; name: string; intro: string; items: KbItem[] }
interface Found { items: (KbItem & { section: string })[] }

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
const isMenu = (i: KbItem) => i.kind === 'item';
const sectionLine = (s: KbSection) => {
  const g = s.items.filter((i) => !isMenu(i)).length, m = s.items.length - g;
  const parts = [g ? plural(g, 'guide') : '', m ? plural(m, 'menu item') : ''].filter(Boolean);
  return parts.length ? parts.join(' · ') : 'Nothing here yet';
};
const kindLine = (i: KbItem) => (isMenu(i) ? `Menu item${i.folder ? ` · ${i.folder}` : ''}${i.group && i.group !== i.folder ? ` · ${i.group}` : ''}` : i.kind === 'file' ? fileKind(i.file_type) : '');

// Menu items in their menu groups, in order of first appearance.
function byGroup(items: KbItem[]) {
  const out: { group: string; items: KbItem[] }[] = [];
  for (const i of items) {
    const g = i.group || 'Other';
    const hit = out.find((x) => x.group === g);
    if (hit) hit.items.push(i); else out.push({ group: g, items: [i] });
  }
  return out;
}

// Folders in order of first appearance; items without a folder stay outside.
function byFolder(items: KbItem[]) {
  const out: { folder: string; items: KbItem[] }[] = [];
  for (const i of items) {
    if (!i.folder) continue;
    const hit = out.find((x) => x.folder === i.folder);
    if (hit) hit.items.push(i); else out.push({ folder: i.folder, items: [i] });
  }
  return out;
}
// "Breakfast – Benedicts" reads as "Benedicts" inside the Breakfast folder.
const inFolder = (group: string, folder?: string | null) => (folder && group.startsWith(folder + ' – ') ? group.slice(folder.length + 3) : group);
const folderPath = (section: string, folder: string) => `/learn/s/${encodeURIComponent(section)}/${encodeURIComponent(folder)}`;

function MenuGroups({ items, folder }: { items: KbItem[]; folder?: string }) {
  const groups = byGroup(items);
  if (!groups.length) return null;
  return (
    <>
      {groups.length > 1 && <p className="kb-jump">{groups.map((g, k) => <a key={g.group} href={`#g${k}`}>{inFolder(g.group, folder)}</a>)}</p>}
      {groups.map((g, k) => (
        <div key={g.group} className="panel kb-group" id={`g${k}`}>
          <h3>{inFolder(g.group, folder)}</h3>
          <ul className="kb-list">{g.items.map((i) => <MenuRow key={i.id} i={i} />)}</ul>
        </div>
      ))}
    </>
  );
}

function MenuRow({ i }: { i: KbItem }) {
  return (
    <li><button className="kb-row kb-menu-row" onClick={() => navigate(`/learn/i/${i.id}`)}>
      <ItemPhoto path={i.photo} alt="" client={staffDb} className="kb-thumb" />
      <span className="grow"><span>{i.title}</span>{i.summary && i.summary !== i.group && <span className="info">{i.summary}</span>}</span>
    </button></li>
  );
}

// --- Router -----------------------------------------------------------------------
export default function Knowledge({ route, onNeedLogin }: { route: string; onNeedLogin: () => void }) {
  const [, , kind, id, sub] = route.split('/');       // /learn/<kind>/<id>[/<folder>]
  if (kind === 's' && id && sub) return <FolderPage id={decodeURIComponent(id)} folder={decodeURIComponent(sub)} onNeedLogin={onNeedLogin} />;
  if (kind === 's' && id) return <SectionPage id={decodeURIComponent(id)} onNeedLogin={onNeedLogin} />;
  if (kind === 'i' && id) return <ItemPage id={decodeURIComponent(id)} onNeedLogin={onNeedLogin} />;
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
          setFound({ items });
        })
        .finally(() => setSearching(false));
    }, 300);
    return () => clearTimeout(timer);
  }, [q, data, onNeedLogin]);

  return (
    <Shell title="Knowledge centre" back="/">
      <h1>Knowledge centre</h1>
      <p className="info">Our training material, by category. Read it before a shift and look things up during one.</p>
      <label className="field kb-search">
        <span className="label">Search</span>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="A dish, a cocktail, a step…" enterKeyHint="search" />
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
  if (!found.items.length) return <p className="note cream">Nothing found for “{q}”. Try a shorter word.</p>;
  return (
    <div>
      {found.items.length > 0 && (
        <div className="panel">
          <h3>Found</h3>
          <ul className="kb-list">
            {found.items.map((i) => (
              <li key={i.id}><button className="kb-row" onClick={() => navigate(`/learn/i/${i.id}`)}>
                <span>{i.title}</span><span className="info">{i.section}{kindLine(i) ? ` · ${kindLine(i)}` : ''}</span>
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
  const guides = s ? s.items.filter((i) => !isMenu(i)) : [];
  const menu = s ? s.items.filter(isMenu) : [];
  const folders = byFolder(menu);
  const loose = menu.filter((i) => !i.folder);
  if (!s) return <Shell title="Knowledge centre" back="/learn">{data && state !== 'loading' ? <p className="note cream">This category isn't available any more.</p> : <Waiting state={state} msg={msg} />}</Shell>;
  return (
    <Shell title="Knowledge centre" back="/learn">
      <h1>{s.name}</h1>
      {s.intro && <p>{s.intro}</p>}
      {state === 'offline' && <p className="note cream">Offline: showing your last copy.</p>}
      {guides.length > 0 && (
        <div className="panel">
          <h3>Guides</h3>
          <ul className="kb-list">
            {guides.map((i) => (
              <li key={i.id}><button className="kb-row" onClick={() => navigate(`/learn/i/${i.id}`)}>
                <span>{i.title}</span>
                <span className="info">{i.kind === 'file' ? `${fileKind(i.file_type)} · ${fileSize(i.file_bytes)}` : 'Page'}{i.summary ? ` · ${i.summary}` : ''}</span>
              </button></li>
            ))}
          </ul>
        </div>
      )}
      {folders.length > 0 && (
        <div className="kb-sections">
          {folders.map((f) => {
            const groups = byGroup(f.items).map((g) => inFolder(g.group, f.folder));
            const pic = f.items.find((i) => i.photo)?.photo;
            return (
              <button key={f.folder} className="panel level-link kb-folder" onClick={() => navigate(folderPath(s.id, f.folder))}>
                <ItemPhoto path={pic} alt="" client={staffDb} className="kb-thumb" />
                <span className="grow">
                  <span className="big">{f.folder}</span>
                  {groups.length > 1 || groups[0] !== f.folder ? <span className="info">{groups.join(' · ')}</span> : null}
                  <span className="info">{plural(f.items.length, 'item')} ›</span>
                </span>
              </button>
            );
          })}
        </div>
      )}
      <MenuGroups items={loose} />
      {!s.items.length && <p className="note cream">Nothing here yet. Check back soon.</p>}
    </Shell>
  );
}

// --- One folder of menu items (Food › Mains, Drinks › Wines…) --------------------------
function FolderPage({ id, folder, onNeedLogin }: { id: string; folder: string; onNeedLogin: () => void }) {
  const { data, state, msg } = useCached<KbSection[]>('ma-kb-index', 'kb_index', undefined, onNeedLogin);
  const s = data?.find((x) => x.id === id);
  const items = s ? s.items.filter((i) => isMenu(i) && i.folder === folder) : [];
  const back = `/learn/s/${encodeURIComponent(id)}`;
  if (!s || !items.length) return <Shell title={s?.name ?? 'Knowledge centre'} back={s ? back : '/learn'}>{data && state !== 'loading' ? <p className="note cream">This folder isn't available any more.</p> : <Waiting state={state} msg={msg} />}</Shell>;
  return (
    <Shell title={s.name} back={back}>
      <h1>{folder}</h1>
      <p className="info">{s.name} · {plural(items.length, 'item')}</p>
      {state === 'offline' && <p className="note cream">Offline: showing your last copy.</p>}
      <MenuGroups items={items} folder={folder} />
    </Shell>
  );
}

// --- A page or a file -----------------------------------------------------------------
function ItemPage({ id, onNeedLogin }: { id: string; onNeedLogin: () => void }) {
  const { data: it, state, msg } = useCached<KbItem>(`ma-kb-item-${id}`, 'kb_item', { p_id: id }, onNeedLogin);
  const back = !it ? '/learn' : it.kind === 'item' && it.folder ? folderPath(it.section_id, it.folder) : `/learn/s/${encodeURIComponent(it.section_id)}`;
  return (
    <Shell title={it?.section ?? 'Knowledge centre'} back={back}>
      {!it ? <Waiting state={state} msg={msg} /> : (
        <article>
          <h1>{it.title}</h1>
          {(it.kind === 'item' ? it.group || it.summary : it.summary) && <p className="info">{it.kind === 'item' ? it.group || it.summary : it.summary}</p>}
          {state === 'offline' && <p className="note cream">Offline: showing your last copy.</p>}
          {it.kind === 'page' ? <RichText text={it.body ?? ''} />
            : it.kind === 'item' ? <MenuItemView title={it.title} item={it.item ?? {}} checked={!!it.allergen_checked} client={staffDb} />
            : <FileView item={it} />}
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
