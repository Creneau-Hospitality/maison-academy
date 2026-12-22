// Page text for the knowledge centre: plain text with a few simple marks, so
// anyone can write a page without learning HTML. Never renders raw HTML.
//   ## Heading        ### Smaller heading
//   - bullet          1. numbered step
//   **bold**          > a note that stands out
//   a blank line starts a new paragraph
// Copyright © 2026 Creneau Hospitality. All rights reserved.
import type { ReactNode } from 'react';

export const FORMAT_HELP = [
  ['## Heading', 'a heading'],
  ['### Heading', 'a smaller heading'],
  ['- item', 'a bullet'],
  ['1. step', 'a numbered step'],
  ['**words**', 'bold'],
  ['> words', 'a note that stands out'],
] as const;

function inline(text: string, key: string): ReactNode[] {
  const out: ReactNode[] = [];
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  parts.forEach((p, k) => {
    if (/^\*\*[^*]+\*\*$/.test(p)) out.push(<strong key={key + k}>{p.slice(2, -2)}</strong>);
    else if (p) out.push(p);
  });
  return out;
}

type Block =
  | { t: 'h2' | 'h3' | 'p' | 'note'; text: string }
  | { t: 'ul' | 'ol'; items: string[] };

export function parse(src: string): Block[] {
  const blocks: Block[] = [];
  let para: string[] = [];
  const flush = () => { if (para.length) { blocks.push({ t: 'p', text: para.join(' ') }); para = []; } };
  for (const raw of src.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trim();
    let m: RegExpMatchArray | null;
    if (!line) { flush(); continue; }
    if ((m = line.match(/^###\s+(.*)$/))) { flush(); blocks.push({ t: 'h3', text: m[1] }); continue; }
    if ((m = line.match(/^##?\s+(.*)$/))) { flush(); blocks.push({ t: 'h2', text: m[1] }); continue; }
    if ((m = line.match(/^>\s?(.*)$/))) {
      flush();
      const last = blocks[blocks.length - 1];
      if (last && last.t === 'note') last.text += ' ' + m[1]; else blocks.push({ t: 'note', text: m[1] });
      continue;
    }
    const bullet = line.match(/^[-*•]\s+(.*)$/);
    const num = line.match(/^\d+[.)]\s+(.*)$/);
    if (bullet || num) {
      flush();
      const t = bullet ? 'ul' : 'ol';
      const last = blocks[blocks.length - 1];
      const text = (bullet ?? num)![1];
      if (last && last.t === t) last.items.push(text); else blocks.push({ t, items: [text] });
      continue;
    }
    para.push(line);
  }
  flush();
  return blocks;
}

export function RichText({ text }: { text: string }) {
  return (
    <div className="rich">
      {parse(text).map((b, k) => {
        const key = 'b' + k;
        switch (b.t) {
          case 'h2': return <h2 key={key}>{inline(b.text, key)}</h2>;
          case 'h3': return <h3 key={key}>{inline(b.text, key)}</h3>;
          case 'note': return <p key={key} className="note sky">{inline(b.text, key)}</p>;
          case 'ul': return <ul key={key}>{b.items.map((x, j) => <li key={j}>{inline(x, key + j)}</li>)}</ul>;
          case 'ol': return <ol key={key}>{b.items.map((x, j) => <li key={j}>{inline(x, key + j)}</li>)}</ol>;
          default: return <p key={key}>{inline(b.text, key)}</p>;
        }
      })}
    </div>
  );
}

export function fileSize(bytes: number | null | undefined) {
  if (!bytes) return '';
  return bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function fileKind(type: string | null | undefined) {
  if (!type) return 'File';
  if (type === 'application/pdf') return 'PDF';
  if (type.startsWith('image/')) return 'Photo';
  if (type.startsWith('video/')) return 'Video';
  return 'File';
}
