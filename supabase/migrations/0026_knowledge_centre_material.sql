-- 0026 · Knowledge centre holds the training material only (David, 23 December 2026).
-- Copyright © 2026 Creneau Hospitality. All rights reserved.
--
-- David: the knowledge centre is for the raw training material, not the question
-- and answer cards (cards stay in daily practice, exams and the programme).
--   * kb_index: guides only ("units" kept as an empty list for phones still on the
--     previous version of the app).
--   * kb_search: guides only.
--   * kb_unit_cards: removed.
--   * kb_publish_section: publish every draft in a category at once (David reviews
--     the imported material, then publishes a whole category).
--   * kb_import / kb_import_run: a one-off loader for the converted training
--     documents, so their text never goes into the public repository. Only the
--     database owner (SQL editor) can use it; it checks a fingerprint first and
--     loads everything as drafts.

create or replace function public.kb_index() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform _kb_reader();
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', s.id, 'name', s.name, 'intro', s.intro,
      'items', coalesce((select jsonb_agg(_kb_item_json(i, false) order by i.sort, i.title)
                         from kb_items i where i.section_id = s.id and i.status = 'published'), '[]'::jsonb),
      'units', '[]'::jsonb
    ) order by s.sort, s.name)
    from kb_sections s where s.active), '[]'::jsonb);
end;
$$;

create or replace function public.kb_search(p_q text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare q text := trim(coalesce(p_q, '')); pat text;
begin
  perform _kb_reader();
  if char_length(q) < 2 then return jsonb_build_object('items', '[]'::jsonb, 'cards', '[]'::jsonb); end if;
  pat := '%' || replace(replace(replace(q, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  return jsonb_build_object(
    'items', coalesce((select jsonb_agg(x.j) from (
        select _kb_item_json(i, false) || jsonb_build_object('section', s.name) j
        from kb_items i join kb_sections s on s.id = i.section_id and s.active
        where i.status = 'published' and (i.title ilike pat or i.summary ilike pat or i.body ilike pat)
        order by (i.title ilike pat) desc, (i.summary ilike pat) desc, i.title limit 40) x), '[]'::jsonb),
    'cards', '[]'::jsonb);
end;
$$;

drop function if exists public.kb_unit_cards(text);

-- Publish every draft in one category (admin, or a reviewer for its track).
create or replace function public.kb_publish_section(p_section text) returns int
language plpgsql volatile security definer set search_path = public as $$
declare who text := current_display_name(); n int;
begin
  if not _kb_editor() then raise exception 'Only studio users can manage the knowledge centre.'; end if;
  if not _kb_can_publish(p_section) then
    raise exception 'Only David or a content reviewer for this category can publish here.';
  end if;
  with done as (
    update kb_items set status = 'published', published_at = now(), published_by = who, updated_at = now(), updated_by = who
    where section_id = p_section and status = 'draft' and (kind = 'file' or char_length(trim(body)) > 0)
    returning id, title)
  select count(*) into n from done;
  insert into audit_log (actor_id, actor, action, entity, entity_id, detail)
  values (auth.uid(), who, 'kb_section_published', 'kb_section', p_section, jsonb_build_object('items', n));
  return n;
end;
$$;

revoke execute on function public.kb_publish_section(text) from public, anon;
grant execute on function public.kb_publish_section(text) to authenticated;

-- ---------------------------------------------------------------------------
-- One-off loader for converted training documents (database owner only)
-- ---------------------------------------------------------------------------
create table if not exists public.kb_import (
  n    int primary key,
  part text not null check (part ~ '^[A-Za-z0-9+/=]*$')
);
alter table public.kb_import enable row level security;
revoke all on public.kb_import from public, anon, authenticated;

-- p_hash: SHA-256 (hex) of the decoded JSON. The JSON is a list of
-- {"section_id", "title", "summary", "body"}; each becomes a draft page.
create or replace function public.kb_import_run(p_hash text) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare raw bytea; doc jsonb; p jsonb; v_pages int := 0; skipped int := 0; base int;
begin
  select decode(string_agg(k.part, '' order by k.n), 'base64') into raw from kb_import k;
  if raw is null then raise exception 'Nothing to import.'; end if;
  if encode(sha256(raw), 'hex') <> lower(p_hash) then
    raise exception 'Fingerprint does not match: nothing imported (got %).', encode(sha256(raw), 'hex');
  end if;
  doc := convert_from(raw, 'UTF8')::jsonb;
  for p in select * from jsonb_array_elements(doc) loop
    if not exists (select 1 from kb_sections where id = p->>'section_id') then
      raise exception 'Unknown category %', p->>'section_id';
    end if;
    if exists (select 1 from kb_items where section_id = p->>'section_id' and title = p->>'title' and status <> 'retired') then
      skipped := skipped + 1; continue;           -- already there: never doubled
    end if;
    select coalesce(max(sort), 0) into base from kb_items where section_id = p->>'section_id';
    insert into kb_items (section_id, kind, title, summary, body, status, sort, created_by, updated_by)
    values (p->>'section_id', 'page', p->>'title', coalesce(p->>'summary', ''), p->>'body', 'draft', base + 1,
            'Training documents import', 'Training documents import');
    v_pages := v_pages + 1;
  end loop;
  insert into audit_log (actor_id, actor, action, entity, entity_id, detail)
  values (null, 'Training documents import', 'kb_imported', 'kb_import', left(p_hash, 12),
          jsonb_build_object('pages', v_pages, 'skipped', skipped));
  truncate kb_import;
  return jsonb_build_object('pages', v_pages, 'skipped', skipped);
end;
$$;

revoke execute on function public.kb_import_run(text) from public, anon, authenticated;
