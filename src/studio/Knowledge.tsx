// Studio · Knowledge centre (David, 22 December 2026; training material only from 23 December).
// Studio users write pages and upload files (PDF, photos, short MP4 videos) into
// categories. The admin, or a content reviewer for the category, publishes.
// The admin adds, renames, orders and hides categories. Menu item templates (23 December):
// written here or imported by the admin from a file; the kitchen check shows the allergens.
// Copyright © 2026 Creneau Hospitality. All rights reserved.
import { Fragment, useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { linkProps, navigate } from '../lib/router';
import { FORMAT_HELP, fileKind, fileSize, RichText } from '../lib/richtext';
import { FileView, type KbItem } from '../staff/Knowledge';
import { fromLines, ItemPhoto, MenuItemView, toLines, type ItemFields } from '../lib/menuitem';

interface Section { id: string; name: string; intro: string; track_id: string | null; sort: number; active: boolean; can_publish: boolean; live_cards: number }
interface AdminItem extends KbItem { status: 'draft' | 'published'; sort: number; updated_by: string | null; published_by: string | null; chars: number }
interface AdminData { admin: boolean; sections: Section[]; items: AdminItem[] }

const TYPES: Record<string, string> = {
  'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'video/mp4': 'mp4',
};
const MAX = 50 * 1024 * 1024;
const BASE = '/studio/knowledge';

export default function KnowledgeAdmin({ path }: { path: string }) {
  const [d, setD] = useState<AdminData | null>(null);
  const [err, setErr] = useState('');
  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('kb_admin');
    if (error) setErr(error.message); else { setD(data as AdminData); setErr(''); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const sub = path.split('?')[0].slice(BASE.length).replace(/^\//, '');
  if (err) return <div className="narrow"><p className="note blush">Couldn't load the knowledge centre: {err}</p><button onClick={() => void load()}>Try again</button></div>;
  if (!d) return <div className="loading">Loading…</div>;
  if (sub === 'categories' && d.admin) return <Categories d={d} reload={load} />;
  if (sub === 'new-page' || sub === 'new-file') return <Editor key={sub} d={d} kind={sub === 'new-page' ? 'page' : 'file'} reload={load} />;
  if (sub === 'new-item') return <ItemEditor key={sub} d={d} reload={load} />;
  if (sub === 'import' && d.admin) return <ImportItems d={d} reload={load} />;
  if (sub.startsWith('edit/')) {
    const it = d.items.find((i) => i.id === sub.slice(5));
    if (!it) return <div className="narrow"><p>That item isn't there any more.</p><a {...linkProps(BASE)}>Back to the knowledge centre</a></div>;
    if (it.kind === 'item') return <ItemEditor key={it.id + it.version} d={d} item={it} reload={load} />;
    return <Editor key={it.id + it.version} d={d} kind={it.kind} item={it} reload={load} />;
  }
  return <List d={d} reload={load} />;
}

// --- List by category ----------------------------------------------------------------
function List({ d, reload }: { d: AdminData; reload: () => Promise<void> }) {
  const [msg, setMsg] = useState<{ kind: 'sky' | 'blush'; text: string } | null>(null);
  const [busy, setBusy] = useState('');
  const act = async (id: string, fn: string, args: Record<string, unknown>, done?: string) => {
    setBusy(id); setMsg(null);
    const { error } = await supabase.rpc(fn, args);
    setBusy('');
    if (error) setMsg({ kind: 'blush', text: error.message }); else { if (done) setMsg({ kind: 'sky', text: done }); await reload(); }
  };
  const drafts = d.items.filter((i) => i.status === 'draft').length;
  const sectionDrafts = (sec: string) => d.items.filter((i) => i.section_id === sec && i.status === 'draft').length;
  const [confirmSec, setConfirmSec] = useState('');
  const canPublishSomewhere = d.sections.some((s) => s.can_publish);
  return (
    <div className="wrap" style={{ maxWidth: 1000 }}>
      <h1>Knowledge centre</h1>
      <p>What staff see under “Knowledge centre” in the app: the training material as pages and files, and the menu item templates, by category. Drafts stay here until they're published.</p>
      {!canPublishSomewhere && <p className="note sky">You can write and upload. David or a content reviewer for the category publishes it.</p>}
      <div className="actions">
        <button onClick={() => navigate(BASE + '/new-page')}>Write a page</button>
        <button className="outline" onClick={() => navigate(BASE + '/new-file')}>Upload a file</button>
        <button className="outline" onClick={() => navigate(BASE + '/new-item')}>Add a menu item</button>
        {d.admin && <button className="text" onClick={() => navigate(BASE + '/import')}>Import menu items</button>}
        {d.admin && <button className="text" onClick={() => navigate(BASE + '/categories')}>Categories</button>}
      </div>
      {drafts > 0 && <p className="info">{drafts} {drafts === 1 ? 'draft' : 'drafts'} waiting to be published.</p>}
      {msg && <p className={'note ' + msg.kind}>{msg.text}</p>}

      {d.sections.filter((s) => s.active).map((s) => {
        const items = d.items.filter((i) => i.section_id === s.id);
        return (
          <section key={s.id} className="panel" style={{ marginTop: 16 }}>
            <h2 style={{ margin: 0 }}>{s.name}</h2>
            <p className="info">{items.length} {items.length === 1 ? 'item' : 'items'}{sectionDrafts(s.id) ? `, ${sectionDrafts(s.id)} ${sectionDrafts(s.id) === 1 ? 'draft' : 'drafts'}` : ''} · {s.can_publish ? 'You can publish here' : 'Publishing: David or a reviewer'}</p>
            {s.can_publish && sectionDrafts(s.id) > 0 && (
              confirmSec === s.id ? (
                <div className="note sky">
                  <p style={{ marginTop: 0 }}>Publish all {sectionDrafts(s.id)} drafts in {s.name}? Staff see them straight away. You can unpublish any of them later.</p>
                  <div className="actions">
                    <button className="small" disabled={!!busy} onClick={async () => { setConfirmSec(''); await act(s.id, 'kb_publish_section', { p_section: s.id }, `Published all drafts in ${s.name}.`); }}>Publish all</button>
                    <button className="small outline" disabled={!!busy} onClick={() => setConfirmSec('')}>Not yet</button>
                  </div>
                </div>
              ) : <button className="small outline" disabled={!!busy} onClick={() => setConfirmSec(s.id)}>Publish all drafts ({sectionDrafts(s.id)})</button>
            )}
            {items.length === 0 && <p className="info">Nothing here yet.</p>}
            {items.map((i, k) => (<Fragment key={i.id}>
              {i.kind === 'item' && i.folder && i.folder !== items[k - 1]?.folder && <h3 className="kb-admin-folder">{i.folder}</h3>}
              <div className="kb-admin-row">
                <span className={'kb-status ' + i.status}>{i.status === 'published' ? 'Published' : 'Draft'}</span>
                <span className="grow">
                  <a {...linkProps(`${BASE}/edit/${i.id}`)}>{i.title}</a><br />
                  <span className="info">{i.kind === 'file' ? `${fileKind(i.file_type)} · ${fileSize(i.file_bytes)}`
                    : i.kind === 'item' ? `Menu item${i.group ? ` · ${i.group}` : ''} · ${i.photo ? 'photo' : 'no photo'} · ${i.allergen_checked ? 'allergens checked' : 'allergens not checked'}`
                    : `Page · ${i.chars.toLocaleString()} characters`}{i.updated_by ? ` · last change ${i.updated_by}` : ''}</span>
                </span>
                <button className="small outline" disabled={!!busy || k === 0} onClick={() => void act(i.id, 'kb_move_item', { p_id: i.id, p_dir: -1 })} aria-label={`Move ${i.title} up`}>↑</button>
                <button className="small outline" disabled={!!busy || k === items.length - 1} onClick={() => void act(i.id, 'kb_move_item', { p_id: i.id, p_dir: 1 })} aria-label={`Move ${i.title} down`}>↓</button>
                {s.can_publish && (i.status === 'draft'
                  ? <button className="small" disabled={!!busy} onClick={() => void act(i.id, 'kb_set_status', { p_id: i.id, p_status: 'published' }, `Published: ${i.title}.`)}>Publish</button>
                  : <button className="small outline" disabled={!!busy} onClick={() => void act(i.id, 'kb_set_status', { p_id: i.id, p_status: 'draft' }, `Taken down: ${i.title}. It's a draft again.`)}>Unpublish</button>)}
              </div>
            </Fragment>))}
          </section>
        );
      })}
    </div>
  );
}

// --- Write a page / upload a file -----------------------------------------------------
function Editor({ d, kind, item, reload }: { d: AdminData; kind: 'page' | 'file'; item?: AdminItem; reload: () => Promise<void> }) {
  const first = d.sections.find((s) => s.active);
  const [section, setSection] = useState(item?.section_id ?? new URLSearchParams(location.search).get('section') ?? first?.id ?? '');
  const [title, setTitle] = useState(item?.title ?? '');
  const [summary, setSummary] = useState(item?.summary ?? '');
  const [body, setBody] = useState(item?.body ?? '');
  const [loaded, setLoaded] = useState(kind === 'file' || !item);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'sky' | 'blush'; text: string } | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const sec = d.sections.find((s) => s.id === section);

  // The list has no page text; fetch it for editing.
  useEffect(() => {
    if (!item || kind !== 'page') return;
    supabase.rpc('kb_item', { p_id: item.id }).then(({ data, error }) => {
      if (error) setMsg({ kind: 'blush', text: error.message }); else { setBody((data as KbItem).body ?? ''); setLoaded(true); }
    });
  }, [item, kind]);

  const pick = (f: File | null) => {
    setMsg(null);
    if (!f) { setFile(null); return; }
    if (!TYPES[f.type]) { setMsg({ kind: 'blush', text: 'Use a PDF, a photo (JPG, PNG, WebP) or an MP4 video. For a Word or PowerPoint file, save it as PDF first.' }); setFile(null); return; }
    if (f.size > MAX) { setMsg({ kind: 'blush', text: `That file is ${fileSize(f.size)}. The limit is 50 MB: shorten the video or reduce the PDF's size first.` }); setFile(null); return; }
    setFile(f);
    if (!title) setTitle(f.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim().slice(0, 120));
  };

  const save = async (publish: boolean) => {
    setMsg(null);
    if (title.trim().length < 2) { setMsg({ kind: 'blush', text: 'Give it a title.' }); return; }
    if (kind === 'page' && publish && !body.trim()) { setMsg({ kind: 'blush', text: 'Write the page before publishing it.' }); return; }
    if (kind === 'file' && !item && !file) { setMsg({ kind: 'blush', text: 'Choose the file to upload.' }); return; }
    setBusy(true);
    let uploaded: string | null = null;
    const p: Record<string, unknown> = { id: item?.id ?? null, section_id: section, kind, title: title.trim(), summary: summary.trim(), body: kind === 'page' ? body : '', publish };
    if (file) {
      uploaded = `${section}/${crypto.randomUUID()}.${TYPES[file.type]}`;
      const { error } = await supabase.storage.from('knowledge').upload(uploaded, file, { contentType: file.type, upsert: false });
      if (error) { setBusy(false); setMsg({ kind: 'blush', text: "Couldn't upload the file: " + error.message }); return; }
      Object.assign(p, { file_path: uploaded, file_name: file.name.slice(0, 200), file_type: file.type, file_bytes: file.size });
    }
    const { data, error } = await supabase.rpc('kb_save_item', { p });
    if (error) {
      if (uploaded) await supabase.storage.from('knowledge').remove([uploaded]);
      setBusy(false); setMsg({ kind: 'blush', text: error.message }); return;
    }
    // A replaced file is no longer needed.
    if (uploaded && item?.file_path && item.file_path !== uploaded) await supabase.storage.from('knowledge').remove([item.file_path]);
    await reload();
    setBusy(false);
    const saved = data as AdminItem;
    navigate(`${BASE}/edit/${saved.id}`);
    setTimeout(() => window.dispatchEvent(new CustomEvent('kb-saved', { detail: saved.status })), 0);
  };

  // Show a note after saving (the editor reloads with the saved version).
  useEffect(() => {
    const on = (e: Event) => {
      const st = (e as CustomEvent).detail;
      setMsg({ kind: 'sky', text: st === 'published' ? 'Saved and published: staff can see it now.' : 'Saved as a draft. Staff see it once it’s published.' });
    };
    window.addEventListener('kb-saved', on);
    return () => window.removeEventListener('kb-saved', on);
  }, []);

  const remove = async () => {
    setBusy(true);
    const { error } = await supabase.rpc('kb_set_status', { p_id: item!.id, p_status: 'retired' });
    if (error) { setBusy(false); setMsg({ kind: 'blush', text: error.message }); setConfirmRemove(false); return; }
    if (item!.file_path) await supabase.storage.from('knowledge').remove([item!.file_path]);
    await reload(); setBusy(false); navigate(BASE);
  };

  const canPublish = !!sec?.can_publish;
  const published = item?.status === 'published';
  return (
    <div className="wrap kb-edit" style={{ maxWidth: 1180 }}>
      <p><a {...linkProps(BASE)}>‹ Knowledge centre</a></p>
      <h1>{item ? item.title : kind === 'page' ? 'Write a page' : 'Upload a file'}</h1>
      {item && <p className="info"><span className={'kb-status ' + item.status}>{published ? 'Published' : 'Draft'}</span> · version {item.version}{item.published_by && published ? ` · published by ${item.published_by}` : ''}</p>}
      {published && !canPublish && <p className="note sky">Saving a change puts this back to draft until David or a reviewer publishes it again.</p>}
      {msg && <p className={'note ' + msg.kind}>{msg.text}</p>}

      <div className="panel">
        <label className="field"><span className="label">Category</span>
          <select value={section} onChange={(e) => setSection(e.target.value)}>
            {d.sections.filter((s) => s.active || s.id === section).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
        <label className="field"><span className="label">Title</span>
          <input value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} placeholder={kind === 'page' ? 'e.g. Opening checklist' : 'e.g. Wine list, December'} />
        </label>
        <label className="field"><span className="label">One line about it (optional)</span>
          <input value={summary} maxLength={300} onChange={(e) => setSummary(e.target.value)} placeholder="Shown under the title in the list" />
        </label>

        {kind === 'file' && (
          <div className="field">
            <span className="label">{item ? 'Replace the file (optional)' : 'File'}</span>
            <input type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,.mp4,application/pdf,image/jpeg,image/png,image/webp,video/mp4"
              onChange={(e) => pick(e.target.files?.[0] ?? null)} />
            <p className="info">PDF, photo (JPG, PNG, WebP) or MP4 video, up to 50 MB. Save Word or PowerPoint files as PDF first.{file ? ` Chosen: ${file.name}, ${fileSize(file.size)}.` : ''}</p>
            {item && !file && <FileView item={item} client={supabase} />}
          </div>
        )}
      </div>

      {kind === 'page' && (
        !loaded ? <div className="loading">Loading the page…</div> : (
          <div className="kb-edit-grid" style={{ marginTop: 16 }}>
            <div>
              <label className="field"><span className="label">Page</span>
                <textarea value={body} onChange={(e) => setBody(e.target.value)} maxLength={60000}
                  placeholder={'## Before doors open\n- Lights and music on\n- Menus clean and in order\n\n> Ask the manager on duty if anything is missing.'} />
              </label>
              <p className="kb-help">Simple marks: {FORMAT_HELP.map(([m, w], k) => <span key={m}>{k ? ' · ' : ''}<code>{m}</code> {w}</span>)}. A blank line starts a new paragraph.</p>
            </div>
            <div>
              <span className="label">How staff see it</span>
              <div className="kb-preview">{body.trim() ? <><h1 style={{ marginTop: 0 }}>{title || 'Title'}</h1><RichText text={body} /></> : <p className="info">Start writing to see the preview.</p>}</div>
            </div>
          </div>
        )
      )}

      <div className="actions" style={{ marginTop: 16 }}>
        <button className={canPublish ? 'outline' : ''} disabled={busy} onClick={() => void save(false)}>{busy ? 'Saving…' : published && canPublish ? 'Save (stays published)' : 'Save as draft'}</button>
        {canPublish && <button disabled={busy} onClick={() => void save(true)}>{busy ? 'Saving…' : published ? 'Save and publish' : 'Save and publish'}</button>}
        {item && !confirmRemove && <button className="text" disabled={busy || (published && !canPublish)} onClick={() => setConfirmRemove(true)}>Remove from the knowledge centre</button>}
      </div>
      {confirmRemove && (
        <div className="note blush">
          <p style={{ marginTop: 0 }}>Remove “{item!.title}”? Staff won't see it any more{item!.file_path ? ' and the file is deleted' : ''}. The record of changes is kept.</p>
          <div className="actions">
            <button className="small" disabled={busy} onClick={() => void remove()}>Remove</button>
            <button className="small outline" disabled={busy} onClick={() => setConfirmRemove(false)}>Keep it</button>
          </div>
        </div>
      )}
    </div>
  );
}

// --- Menu item template -----------------------------------------------------------------
const PHOTO_TYPES: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
interface FullItem { item_full: ItemFields; allergen_checked_by: string | null; allergen_checked_at: string | null; can_check_allergens: boolean }

function ItemEditor({ d, item, reload }: { d: AdminData; item?: AdminItem; reload: () => Promise<void> }) {
  const first = d.sections.find((s) => s.id === 'food' && s.active) ?? d.sections.find((s) => s.active);
  const [section, setSection] = useState(item?.section_id ?? new URLSearchParams(location.search).get('section') ?? first?.id ?? '');
  const [title, setTitle] = useState(item?.title ?? '');
  const [f, setF] = useState<ItemFields>({});
  const [lists, setLists] = useState<Record<string, string>>({ selling_points: '', pairings: '', upsell: '', notes: '' });
  const [full, setFull] = useState<FullItem | null>(null);
  const [loaded, setLoaded] = useState(!item);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'sky' | 'blush'; text: string } | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const sec = d.sections.find((s) => s.id === section);

  useEffect(() => {
    if (!item) return;
    supabase.rpc('kb_item', { p_id: item.id }).then(({ data, error }) => {
      if (error) { setMsg({ kind: 'blush', text: error.message }); return; }
      const x = data as FullItem; const it = x.item_full ?? {};
      setFull(x); setF(it);
      setLists({ selling_points: fromLines(it.selling_points), pairings: fromLines(it.pairings), upsell: fromLines(it.upsell), notes: fromLines(it.notes) });
      setLoaded(true);
    });
  }, [item]);

  const set = (k: keyof ItemFields, v: string) => setF((o) => ({ ...o, [k]: v }));
  const inSection = d.items.filter((x) => x.section_id === section && x.kind === 'item');
  const folderNames = [...new Set(inSection.map((x) => x.folder).filter((x): x is string => !!x))];
  const groupNames = [...new Set(inSection.filter((x) => !f.folder || x.folder === f.folder).map((x) => x.group).filter((x): x is string => !!x))];
  const current: ItemFields = { ...f, selling_points: toLines(lists.selling_points), pairings: toLines(lists.pairings), upsell: toLines(lists.upsell), notes: toLines(lists.notes) };
  const checked = !!full?.allergen_checked_at;
  const allergyChanged = checked && ((f.allergens ?? '') !== (full?.item_full.allergens ?? '') || (f.dietary ?? '') !== (full?.item_full.dietary ?? ''));

  const pickPhoto = (file: File | null) => {
    setMsg(null);
    if (!file) { setPhotoFile(null); return; }
    if (!PHOTO_TYPES[file.type]) { setMsg({ kind: 'blush', text: 'Use a JPG, PNG or WebP photo.' }); return; }
    if (file.size > 10 * 1024 * 1024) { setMsg({ kind: 'blush', text: `That photo is ${fileSize(file.size)}. Use one under 10 MB.` }); return; }
    setPhotoFile(file);
  };

  const save = async (publish: boolean) => {
    setMsg(null);
    if (title.trim().length < 2) { setMsg({ kind: 'blush', text: 'Give it a name.' }); return; }
    if (publish && !(f.description ?? '').trim()) { setMsg({ kind: 'blush', text: 'Write the description before publishing.' }); return; }
    setBusy(true);
    const it = { ...current };
    let uploaded: string | null = null;
    if (photoFile) {
      uploaded = `${section}/${crypto.randomUUID()}.${PHOTO_TYPES[photoFile.type]}`;
      const { error } = await supabase.storage.from('knowledge').upload(uploaded, photoFile, { contentType: photoFile.type, upsert: false });
      if (error) { setBusy(false); setMsg({ kind: 'blush', text: "Couldn't upload the photo: " + error.message }); return; }
      it.photo = uploaded;
    }
    const old = full?.item_full.photo;
    const { data, error } = await supabase.rpc('kb_save_item', { p: { id: item?.id ?? null, section_id: section, kind: 'item', title: title.trim(), summary: (f.group ?? '').trim(), item: it, publish } });
    if (error) {
      if (uploaded) await supabase.storage.from('knowledge').remove([uploaded]);
      setBusy(false); setMsg({ kind: 'blush', text: error.message }); return;
    }
    if (old && old !== it.photo && !old.startsWith('menu/')) await supabase.storage.from('knowledge').remove([old]);
    await reload(); setBusy(false);
    const saved = data as AdminItem;
    navigate(`${BASE}/edit/${saved.id}`);
    setTimeout(() => window.dispatchEvent(new CustomEvent('kb-saved', { detail: saved.status })), 0);
  };
  useEffect(() => {
    const on = (e: Event) => setMsg({ kind: 'sky', text: (e as CustomEvent).detail === 'published' ? 'Saved and published: staff can see it now.' : 'Saved as a draft. Staff see it once it’s published.' });
    window.addEventListener('kb-saved', on);
    return () => window.removeEventListener('kb-saved', on);
  }, []);

  const kitchenCheck = async (on: boolean) => {
    setBusy(true); setMsg(null);
    const { error } = await supabase.rpc('kb_item_allergen_check', { p_id: item!.id, p_checked: on });
    setBusy(false);
    if (error) { setMsg({ kind: 'blush', text: error.message }); return; }
    await reload();
    setTimeout(() => setMsg({ kind: 'sky', text: on ? 'Kitchen check recorded: staff now see the allergens.' : 'Kitchen check withdrawn: staff no longer see the allergens.' }), 0);
  };

  const remove = async () => {
    setBusy(true);
    const { error } = await supabase.rpc('kb_set_status', { p_id: item!.id, p_status: 'retired' });
    if (error) { setBusy(false); setMsg({ kind: 'blush', text: error.message }); setConfirmRemove(false); return; }
    const old = full?.item_full.photo;
    if (old && !old.startsWith('menu/')) await supabase.storage.from('knowledge').remove([old]);
    await reload(); setBusy(false); navigate(BASE);
  };

  const canPublish = !!sec?.can_publish;
  const published = item?.status === 'published';
  const area = (k: string, label: string, hint: string, rows = 4) => (
    <label className="field"><span className="label">{label}</span>
      <textarea className="kb-short" rows={rows} value={lists[k]} onChange={(e) => setLists((o) => ({ ...o, [k]: e.target.value }))} placeholder={hint} />
    </label>
  );
  return (
    <div className="wrap kb-edit" style={{ maxWidth: 1180 }}>
      <p><a {...linkProps(BASE)}>‹ Knowledge centre</a></p>
      <h1>{item ? item.title : 'Add a menu item'}</h1>
      {item && <p className="info"><span className={'kb-status ' + item.status}>{published ? 'Published' : 'Draft'}</span> · version {item.version}{item.published_by && published ? ` · published by ${item.published_by}` : ''}</p>}
      {published && !canPublish && <p className="note sky">Saving a change puts this back to draft until David or a reviewer publishes it again.</p>}
      {msg && <p className={'note ' + msg.kind}>{msg.text}</p>}
      {!loaded ? <div className="loading">Loading the item…</div> : (
        <div className="kb-edit-grid">
          <div>
            <div className="panel">
              <label className="field"><span className="label">Category</span>
                <select value={section} onChange={(e) => setSection(e.target.value)}>
                  {d.sections.filter((s) => s.active || s.id === section).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </label>
              <label className="field"><span className="label">Name</span>
                <input value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Burrata" />
              </label>
              <label className="field"><span className="label">Folder</span>
                <input value={f.folder ?? ''} maxLength={80} list="kb-folders" onChange={(e) => set('folder', e.target.value)} placeholder="e.g. Mains" />
                <datalist id="kb-folders">{folderNames.map((n) => <option key={n} value={n} />)}</datalist>
              </label>
              <label className="field"><span className="label">Menu section</span>
                <input value={f.group ?? ''} maxLength={80} list="kb-groups" onChange={(e) => set('group', e.target.value)} placeholder="e.g. Sharing" />
                <datalist id="kb-groups">{groupNames.map((n) => <option key={n} value={n} />)}</datalist>
              </label>
              <p className="info" style={{ marginTop: -4 }}>Staff open the category, then the folder, then the menu section. Pick an existing folder or type a new one.</p>
              <div className="field"><span className="label">Photo</span>
                {f.photo && !photoFile && <ItemPhoto path={f.photo} alt={title} client={supabase} className="kb-thumb big" />}
                <input type="file" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" onChange={(e) => pickPhoto(e.target.files?.[0] ?? null)} />
                <p className="info">{photoFile ? `Chosen: ${photoFile.name}, ${fileSize(photoFile.size)}. It's uploaded when you save.` : f.photo ? 'Choose a new photo to replace it.' : 'JPG, PNG or WebP, up to 10 MB.'}
                  {f.photo && !photoFile && <> <button type="button" className="text small" onClick={() => set('photo', '')}>Remove the photo</button></>}</p>
              </div>
              <label className="field"><span className="label">Description (as told to the guest)</span>
                <textarea className="kb-short" rows={4} value={f.description ?? ''} maxLength={1500} onChange={(e) => set('description', e.target.value)} />
              </label>
              {area('selling_points', 'Key selling points (one per line)', 'Slow-cooked for eight hours\nMade to share')}
              <label className="field"><span className="label">What's in it</span>
                <textarea className="kb-short" rows={3} value={f.ingredients ?? ''} maxLength={1500} onChange={(e) => set('ingredients', e.target.value)} />
              </label>
              <label className="field"><span className="label">How it's made or served (glass, garnish, cooking)</span>
                <textarea className="kb-short" rows={2} value={f.method ?? ''} maxLength={1500} onChange={(e) => set('method', e.target.value)} />
              </label>
              <label className="field"><span className="label">Good to know (background for staff)</span>
                <textarea className="kb-short" rows={3} value={f.background ?? ''} maxLength={1500} onChange={(e) => set('background', e.target.value)} />
              </label>
              {area('pairings', 'Pair it with (one per line)', 'A glass of Chablis: fresh and crisp with fish')}
              {area('upsell', 'Upsell lines (one per line)', '“Would you like to add grilled prawns?”')}
            </div>
            <div className="panel" style={{ marginTop: 16 }}>
              <h3 style={{ marginTop: 0 }}>Allergens and dietary</h3>
              <p className="info">Staff only see these once someone marked as an allergen checker records the kitchen check. Changing them clears the check.</p>
              <label className="field"><span className="label">Allergens</span>
                <input value={f.allergens ?? ''} maxLength={1500} onChange={(e) => set('allergens', e.target.value)} placeholder="e.g. Milk, gluten (or none)" />
              </label>
              <label className="field"><span className="label">Dietary marks</span>
                <input value={f.dietary ?? ''} maxLength={200} onChange={(e) => set('dietary', e.target.value)} placeholder="e.g. Vegetarian, gluten free" />
              </label>
              {item && (
                <p className="info">{checked ? `Kitchen check recorded by ${full?.allergen_checked_by} on ${new Date(full!.allergen_checked_at!).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}.` : 'Kitchen check not recorded yet.'}
                  {allergyChanged && ' Saving these changes clears it.'}</p>
              )}
              {item && full?.can_check_allergens && (
                checked ? <button className="small outline" disabled={busy} onClick={() => void kitchenCheck(false)}>Withdraw the kitchen check</button>
                  : <button className="small" disabled={busy || allergyChanged || (!(full.item_full.allergens ?? '') && !(full.item_full.dietary ?? ''))} onClick={() => void kitchenCheck(true)}>Record the kitchen check</button>
              )}
            </div>
            <div className="panel" style={{ marginTop: 16 }}>
              {area('notes', 'Notes shown to staff (one per line, optional)', 'To confirm: …', 3)}
            </div>
          </div>
          <div>
            <span className="label">How staff see it</span>
            <div className="kb-preview"><h1 style={{ marginTop: 0 }}>{title || 'Name'}</h1>{(f.folder || f.group) && <p className="info">{[f.folder, f.group].filter(Boolean).join(' › ')}</p>}
              <MenuItemView title={title} item={photoFile ? { ...current, photo: undefined } : current} checked={checked && !allergyChanged} client={supabase} studio /></div>
          </div>
        </div>
      )}
      <div className="actions" style={{ marginTop: 16 }}>
        <button className={canPublish ? 'outline' : ''} disabled={busy || !loaded} onClick={() => void save(false)}>{busy ? 'Saving…' : published && canPublish ? 'Save (stays published)' : 'Save as draft'}</button>
        {canPublish && <button disabled={busy || !loaded} onClick={() => void save(true)}>{busy ? 'Saving…' : 'Save and publish'}</button>}
        {item && !confirmRemove && <button className="text" disabled={busy || (published && !canPublish)} onClick={() => setConfirmRemove(true)}>Remove from the knowledge centre</button>}
      </div>
      {confirmRemove && (
        <div className="note blush">
          <p style={{ marginTop: 0 }}>Remove “{item!.title}”? Staff won't see it any more. The record of changes is kept.</p>
          <div className="actions">
            <button className="small" disabled={busy} onClick={() => void remove()}>Remove</button>
            <button className="small outline" disabled={busy} onClick={() => setConfirmRemove(false)}>Keep it</button>
          </div>
        </div>
      )}
    </div>
  );
}

// --- Import menu items from a file (admin) ------------------------------------------------
interface ImportRow { section_id: string; title: string; summary?: string; item?: ItemFields }
function ImportItems({ d, reload }: { d: AdminData; reload: () => Promise<void> }) {
  const [rows, setRows] = useState<ImportRow[] | null>(null);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'sky' | 'blush'; text: string } | null>(null);
  const read = async (file: File | null) => {
    setMsg(null); setRows(null);
    if (!file) return;
    try {
      const x = JSON.parse(await file.text());
      const list: ImportRow[] = Array.isArray(x) ? x : x?.items;
      if (!Array.isArray(list) || !list.length || !list.every((r) => r && typeof r.title === 'string' && typeof r.section_id === 'string')) throw new Error('shape');
      setRows(list); setName(file.name);
    } catch { setMsg({ kind: 'blush', text: 'That file isn’t a menu items file. Use the .json file prepared for the import.' }); }
  };
  const counts = rows ? d.sections.map((s) => ({ s, n: rows.filter((r) => r.section_id === s.id).length })).filter((x) => x.n) : [];
  const unknown = rows ? rows.filter((r) => !d.sections.some((s) => s.id === r.section_id)).length : 0;
  const go = async () => {
    setBusy(true); setMsg(null);
    const { data, error } = await supabase.rpc('kb_import_items', { p: rows });
    setBusy(false);
    if (error) { setMsg({ kind: 'blush', text: error.message }); return; }
    const r = data as { added: number; skipped: number };
    await reload();
    setRows(null);
    setMsg({ kind: 'sky', text: `Imported ${r.added} menu ${r.added === 1 ? 'item' : 'items'} as drafts.${r.skipped ? ` ${r.skipped} were already there and were left as they are.` : ''} Review them in the list, then publish.` });
  };
  return (
    <div className="wrap" style={{ maxWidth: 800 }}>
      <p><a {...linkProps(BASE)}>‹ Knowledge centre</a></p>
      <h1>Import menu items</h1>
      <p>Adds menu item templates from a prepared file. Everything arrives as a draft. Items whose name is already in that category are left as they are, so importing the same file twice is safe.</p>
      {msg && <p className={'note ' + msg.kind}>{msg.text}</p>}
      <div className="panel">
        <label className="field"><span className="label">File (.json)</span>
          <input type="file" accept=".json,application/json" onChange={(e) => { void read(e.target.files?.[0] ?? null); e.target.value = ''; }} />
        </label>
        {rows && (
          <>
            <p><strong>{name}</strong>: {rows.length} menu items · {counts.map((c) => `${c.s.name} ${c.n}`).join(' · ')}{unknown ? ` · ${unknown} with an unknown category` : ''}</p>
            <button disabled={busy || unknown > 0} onClick={() => void go()}>{busy ? 'Importing…' : `Import ${rows.length} items as drafts`}</button>
          </>
        )}
      </div>
    </div>
  );
}

// --- Categories (admin) ---------------------------------------------------------------
function Categories({ d, reload }: { d: AdminData; reload: () => Promise<void> }) {
  const [name, setName] = useState('');
  const [intro, setIntro] = useState('');
  const [msg, setMsg] = useState<{ kind: 'sky' | 'blush'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const call = async (fn: string, args: Record<string, unknown>, done?: string) => {
    setBusy(true); setMsg(null);
    const { error } = await supabase.rpc(fn, args);
    setBusy(false);
    if (error) { setMsg({ kind: 'blush', text: error.message }); return false; }
    if (done) setMsg({ kind: 'sky', text: done });
    await reload(); return true;
  };
  return (
    <div className="wrap" style={{ maxWidth: 1000 }}>
      <p><a {...linkProps(BASE)}>‹ Knowledge centre</a></p>
      <h1>Categories</h1>
      <p>The categories staff see in the knowledge centre, in this order.</p>
      {msg && <p className={'note ' + msg.kind}>{msg.text}</p>}
      <div className="panel">
        {d.sections.map((s, k) => <CategoryRow key={s.id + s.name + s.intro + s.active} s={s} first={k === 0} last={k === d.sections.length - 1}
          count={d.items.filter((i) => i.section_id === s.id).length} busy={busy} call={call} />)}
      </div>
      <form className="panel" style={{ marginTop: 16 }} onSubmit={async (e) => {
        e.preventDefault();
        if (await call('kb_save_section', { p: { name, intro } }, `Added: ${name.trim()}.`)) { setName(''); setIntro(''); }
      }}>
        <h3>Add a category</h3>
        <label className="field"><span className="label">Name</span><input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="e.g. Health and safety" /></label>
        <label className="field"><span className="label">One line about it (optional)</span><input value={intro} maxLength={300} onChange={(e) => setIntro(e.target.value)} /></label>
        <button disabled={busy || name.trim().length < 2}>Add</button>
      </form>
    </div>
  );
}

function CategoryRow({ s, first, last, count, busy, call }: {
  s: Section; first: boolean; last: boolean; count: number; busy: boolean;
  call: (fn: string, args: Record<string, unknown>, done?: string) => Promise<boolean>;
}) {
  const [name, setName] = useState(s.name);
  const [intro, setIntro] = useState(s.intro);
  const changed = name !== s.name || intro !== s.intro;
  return (
    <div className="kb-admin-row">
      <span className="grow">
        <input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} aria-label="Category name" style={{ width: '100%' }} />
        <input value={intro} maxLength={300} onChange={(e) => setIntro(e.target.value)} aria-label="One line about it" placeholder="One line about it (optional)" style={{ width: '100%', marginTop: 6 }} />
        <span className="info">{count} {count === 1 ? 'guide' : 'guides'}{s.active ? '' : ' · hidden from staff'}</span>
      </span>
      {changed && <button className="small" disabled={busy} onClick={() => void call('kb_save_section', { p: { id: s.id, name, intro } }, 'Saved.')}>Save</button>}
      <button className="small outline" disabled={busy || first} onClick={() => void call('kb_move_section', { p_id: s.id, p_dir: -1 })} aria-label={`Move ${s.name} up`}>↑</button>
      <button className="small outline" disabled={busy || last} onClick={() => void call('kb_move_section', { p_id: s.id, p_dir: 1 })} aria-label={`Move ${s.name} down`}>↓</button>
      <button className="small text" disabled={busy} onClick={() => void call('kb_save_section', { p: { id: s.id, name: s.name, active: !s.active } }, s.active ? `${s.name} is hidden from staff.` : `${s.name} shows for staff again.`)}>{s.active ? 'Hide' : 'Show'}</button>
    </div>
  );
}
