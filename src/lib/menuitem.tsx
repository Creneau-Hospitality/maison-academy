// Menu item template (David, 23 December 2026): photo, guest description, key selling
// points, what's in it and how it's made, pairings, upsell lines, and allergens and
// dietary marks, which staff see only once the kitchen check is recorded.
// Shared by the staff app and the studio preview.
// Copyright © 2026 Creneau Hospitality. All rights reserved.
import { useEffect, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';

export interface ItemFields {
  folder?: string; group?: string; photo?: string; description?: string; selling_points?: string[];
  ingredients?: string; method?: string; background?: string; pairings?: string[]; upsell?: string[];
  allergens?: string; dietary?: string; notes?: string[];
}

export const LIST_FIELDS = ['selling_points', 'pairings', 'upsell', 'notes'] as const;

// An app picture (menu/...) is served by the app and kept on the phone after the
// first view; an uploaded photo comes from the private bucket through a short-lived link.
export function ItemPhoto({ path, alt, client, className }: { path?: string | null; alt: string; client: SupabaseClient; className?: string }) {
  const [url, setUrl] = useState<string | null>(path && path.startsWith('menu/') ? '/' + path : null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
    if (!path) { setUrl(null); return; }
    if (path.startsWith('menu/')) { setUrl('/' + path); return; }
    let live = true;
    client.storage.from('knowledge').createSignedUrl(path, 3600).then(({ data }) => { if (live) { if (data) setUrl(data.signedUrl); else setFailed(true); } });
    return () => { live = false; };
  }, [path, client]);
  if (!path || failed) return null;
  if (!url) return <div className={(className ?? '') + ' kb-photo-wait'} aria-hidden="true" />;
  return <img src={url} alt={alt} className={className} loading="lazy" onError={() => setFailed(true)} />;
}

const Bullets = ({ lines }: { lines?: string[] }) =>
  lines && lines.length ? <ul className="kb-bullets">{lines.map((l, k) => <li key={k}>{l}</li>)}</ul> : null;

export function MenuItemView({ title, item, checked, client, studio = false }: {
  title: string; item: ItemFields; checked: boolean; client: SupabaseClient; studio?: boolean;
}) {
  const made = item.ingredients || item.method;
  return (
    <div className="kb-menu-item">
      <ItemPhoto path={item.photo} alt={title} client={client} className="kb-item-photo" />
      {item.description && <p className="kb-lead">{item.description}</p>}

      {!!item.selling_points?.length && (
        <section className="kb-item-part kb-sell">
          <h2>Key selling points</h2>
          <Bullets lines={item.selling_points} />
        </section>
      )}

      {made && (
        <section className="kb-item-part">
          <h2>What's in it</h2>
          {item.ingredients && <p>{item.ingredients}</p>}
          {item.method && <p className="info-strong">{item.method}</p>}
        </section>
      )}

      {item.background && (
        <section className="kb-item-part">
          <h2>Good to know</h2>
          <p>{item.background}</p>
        </section>
      )}

      {!!item.pairings?.length && (
        <section className="kb-item-part">
          <h2>Pair it with</h2>
          <Bullets lines={item.pairings} />
        </section>
      )}

      {!!item.upsell?.length && (
        <section className="kb-item-part">
          <h2>Upsell</h2>
          <Bullets lines={item.upsell} />
        </section>
      )}

      <section className="kb-item-part kb-allergy">
        <h2>Allergens and dietary</h2>
        {checked ? (
          <>
            {item.allergens && <p><strong>Allergens:</strong> {item.allergens}</p>}
            {item.dietary && <p><strong>Dietary:</strong> {item.dietary}</p>}
            <p className="info">Checked by the kitchen. If a guest mentions an allergy, still tell the head chef.</p>
          </>
        ) : (
          <p>{studio && (item.allergens || item.dietary)
            ? 'Staff don’t see the allergens until the kitchen check is recorded.'
            : 'Not checked by the kitchen yet. If a guest mentions an allergy, ask the head chef. Never guess.'}</p>
        )}
        {studio && !checked && (item.allergens || item.dietary) && (
          <p className="info">Draft for the kitchen: {[item.allergens && `allergens: ${item.allergens}`, item.dietary && `dietary: ${item.dietary}`].filter(Boolean).join(' · ')}</p>
        )}
      </section>

      {item.notes?.map((n, k) => <p key={k} className="note cream">{n}</p>)}
    </div>
  );
}

// Text box <-> list of lines.
export const toLines = (s: string) => s.split('\n').map((l) => l.trim()).filter(Boolean);
export const fromLines = (a?: string[]) => (a ?? []).join('\n');
