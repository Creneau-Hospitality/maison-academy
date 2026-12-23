-- 0027 · Menu item templates in the knowledge centre (David, 23 December 2026).
-- Copyright © 2026 Creneau Hospitality. All rights reserved.
--
-- David: one template per food and drink item, with a photo, the guest description,
-- key selling points and lines that help servers understand and upsell the item.
-- Chosen with David: Claude drafts every item from the menu file, the drinks manual
-- and the sales guide, all as drafts for review; fields include ingredients and how
-- it's made, good to know, pairings and upsell lines, and allergens and dietary marks, which staff
-- only see once the kitchen check is recorded. Reading only (no new cards).
--
--   * kb_items.kind gains 'item'; the template lives in kb_items.item (jsonb).
--   * Allergen check per item (allergen checkers only). Changing the allergens or
--     dietary marks clears the check.
--   * Photos: an app picture (menu/...) or a photo uploaded to the private bucket.
--   * kb_import_items: the admin imports a file of item drafts from the studio.

alter table public.kb_items drop constraint if exists kb_items_kind_check;
alter table public.kb_items add constraint kb_items_kind_check check (kind in ('page', 'file', 'item'));
alter table public.kb_items add column if not exists item jsonb not null default '{}'::jsonb;
alter table public.kb_items add column if not exists allergen_checked_by text;
alter table public.kb_items add column if not exists allergen_checked_at timestamptz;
alter table public.kb_items drop constraint if exists kb_item_has_text;
alter table public.kb_items add constraint kb_item_has_text
  check (kind <> 'item' or status <> 'published' or char_length(trim(coalesce(item->>'description', ''))) > 0);

-- Keep only the known fields, with sensible lengths. Lists hold up to 8 lines.
create or replace function public._kb_clean_item(p jsonb) returns jsonb
language plpgsql immutable as $$
declare
  t text; k text; v_out jsonb := '{}'::jsonb; arr jsonb; x jsonb;
  texts text[] := array['group', 'description', 'ingredients', 'method', 'background', 'allergens', 'dietary'];
  lists text[] := array['selling_points', 'pairings', 'upsell', 'notes'];
begin
  p := coalesce(p, '{}'::jsonb);
  foreach k in array texts loop
    t := trim(coalesce(p->>k, ''));
    if char_length(t) > (case when k = 'group' then 80 else 1500 end) then
      raise exception 'The % is too long.', replace(k, '_', ' ');
    end if;
    if t <> '' then v_out := v_out || jsonb_build_object(k, t); end if;
  end loop;
  foreach k in array lists loop
    arr := '[]'::jsonb;
    if jsonb_typeof(p->k) = 'array' then
      for x in select * from jsonb_array_elements(p->k) loop
        t := trim(coalesce(x #>> '{}', ''));
        if t = '' then continue; end if;
        if char_length(t) > 400 then raise exception 'One of the % lines is too long.', replace(k, '_', ' '); end if;
        arr := arr || to_jsonb(t);
      end loop;
    end if;
    if jsonb_array_length(arr) > 8 then raise exception 'Keep the % to 8 lines or fewer.', replace(k, '_', ' '); end if;
    if jsonb_array_length(arr) > 0 then v_out := v_out || jsonb_build_object(k, arr); end if;
  end loop;
  t := trim(coalesce(p->>'photo', ''));
  if t <> '' then
    if t !~ '^menu/[a-z0-9-]+(/[a-z0-9-]+)*\.(jpg|jpeg|png|webp)$'
       and t !~ '^[a-z0-9-]{2,40}/[0-9a-f-]{36}\.(jpg|jpeg|png|webp)$' then
      raise exception 'Add the photo again.';
    end if;
    v_out := v_out || jsonb_build_object('photo', t);
  end if;
  return v_out;
end;
$$;

-- What staff see. Allergens and dietary marks only once the kitchen check is recorded.
create or replace function public._kb_staff_item(i public.kb_items) returns jsonb
language sql stable as $$
  select case when i.allergen_checked_at is not null then i.item
              else i.item - 'allergens' - 'dietary' end;
$$;

create or replace function public._kb_item_json(i public.kb_items, p_body boolean) returns jsonb
language sql stable as $$
  select jsonb_build_object(
    'id', i.id, 'section_id', i.section_id, 'kind', i.kind, 'title', i.title, 'summary', i.summary,
    'file_path', i.file_path, 'file_name', i.file_name, 'file_type', i.file_type, 'file_bytes', i.file_bytes,
    'updated_at', coalesce(i.published_at, i.updated_at), 'version', i.version)
    || case when i.kind = 'item' then jsonb_build_object(
         'group', i.item->>'group', 'photo', i.item->>'photo',
         'allergen_checked', i.allergen_checked_at is not null) else '{}'::jsonb end
    || case when p_body then jsonb_build_object('body', i.body)
         || case when i.kind = 'item' then jsonb_build_object('item', _kb_staff_item(i)) else '{}'::jsonb end
       else '{}'::jsonb end;
$$;

-- Studio users get the full template, with who recorded the kitchen check.
create or replace function public.kb_item(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare i kb_items;
begin
  perform _kb_reader();
  select * into i from kb_items where id = p_id;
  if i.id is null or (i.status <> 'published' and not _kb_editor()) then
    raise exception 'This item isn''t available any more.';
  end if;
  return _kb_item_json(i, true) || jsonb_build_object('status', i.status,
    'section', (select name from kb_sections where id = i.section_id))
    || case when i.kind = 'item' and _kb_editor() then jsonb_build_object(
         'item_full', i.item, 'allergen_checked_by', i.allergen_checked_by, 'allergen_checked_at', i.allergen_checked_at,
         'can_check_allergens', is_allergen_checker())
       else '{}'::jsonb end;
end;
$$;

-- Staff may open an uploaded item photo only while the item is published.
create or replace function public._kb_file_open(p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select public._kb_editor() or (public._kb_is_staff() and exists (
    select 1 from kb_items i where i.status = 'published'
      and (i.file_path = p_name or (i.kind = 'item' and i.item->>'photo' = p_name))));
$$;

create or replace function public.kb_save_item(p jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  i kb_items; v_id uuid := nullif(p->>'id', '')::uuid; v_sec text := p->>'section_id';
  v_publish boolean := coalesce((p->>'publish')::boolean, false); who text := current_display_name();
  v_kind text := coalesce(p->>'kind', 'page'); v_item jsonb := '{}'::jsonb; v_clear boolean := false;
begin
  if not _kb_editor() then raise exception 'Only studio users can manage the knowledge centre.'; end if;
  if not exists (select 1 from kb_sections where id = v_sec) then raise exception 'Choose a category.'; end if;
  if v_kind not in ('page', 'file', 'item') then raise exception 'Unknown kind of item.'; end if;
  if v_publish and not _kb_can_publish(v_sec) then
    raise exception 'Only David or a content reviewer for this category can publish here. Save it as a draft.';
  end if;
  if v_kind = 'file' and coalesce(p->>'file_path', '') !~ '^[a-z0-9-]{2,40}/[0-9a-f-]{36}\.[a-z0-9]{2,5}$' then
    raise exception 'Upload the file again.';
  end if;
  if v_kind = 'item' then
    v_item := _kb_clean_item(p->'item');
    if v_publish and coalesce(v_item->>'description', '') = '' then
      raise exception 'Write the description before publishing.';
    end if;
  end if;

  if v_id is null then
    insert into kb_items (section_id, kind, title, summary, body, item, file_path, file_name, file_type, file_bytes,
                          status, sort, created_by, updated_by, published_at, published_by)
    values (v_sec, v_kind, trim(p->>'title'), coalesce(trim(p->>'summary'), ''),
            case when v_kind = 'page' then coalesce(p->>'body', '') else '' end, v_item,
            case when v_kind = 'file' then p->>'file_path' end, case when v_kind = 'file' then p->>'file_name' end,
            case when v_kind = 'file' then p->>'file_type' end, case when v_kind = 'file' then (p->>'file_bytes')::bigint end,
            case when v_publish then 'published' else 'draft' end,
            coalesce((select max(sort) + 1 from kb_items where section_id = v_sec), 1), who, who,
            case when v_publish then now() end, case when v_publish then who end)
    returning * into i;
    insert into audit_log (actor_id, actor, action, entity, entity_id, detail)
    values (auth.uid(), who, 'kb_item_created', 'kb_item', i.id::text, jsonb_build_object('title', i.title, 'status', i.status));
  else
    select * into i from kb_items where id = v_id for update;
    if i.id is null or i.status = 'retired' then raise exception 'This item isn''t available any more.'; end if;
    if i.section_id <> v_sec and i.status = 'published' and not _kb_can_publish(i.section_id) then
      raise exception 'Only David or a content reviewer can move a published item.';
    end if;
    v_clear := i.kind = 'item' and (coalesce(i.item->>'allergens', '') <> coalesce(v_item->>'allergens', '')
                                 or coalesce(i.item->>'dietary', '') <> coalesce(v_item->>'dietary', ''));
    update kb_items set
      section_id = v_sec, title = trim(p->>'title'), summary = coalesce(trim(p->>'summary'), ''),
      body = case when kind = 'page' then coalesce(p->>'body', '') else body end,
      item = case when kind = 'item' then v_item else item end,
      allergen_checked_at = case when v_clear then null else allergen_checked_at end,
      allergen_checked_by = case when v_clear then null else allergen_checked_by end,
      file_path  = case when kind = 'file' then coalesce(p->>'file_path', file_path) else null end,
      file_name  = case when kind = 'file' then coalesce(p->>'file_name', file_name) else null end,
      file_type  = case when kind = 'file' then coalesce(p->>'file_type', file_type) else null end,
      file_bytes = case when kind = 'file' then coalesce((p->>'file_bytes')::bigint, file_bytes) else null end,
      status = case when v_publish then 'published' when _kb_can_publish(v_sec) then status else 'draft' end,
      published_at = case when v_publish then now() when _kb_can_publish(v_sec) then published_at else null end,
      published_by = case when v_publish then who when _kb_can_publish(v_sec) then published_by else null end,
      version = version + 1, updated_at = now(), updated_by = who
    where id = v_id returning * into i;
    insert into audit_log (actor_id, actor, action, entity, entity_id, detail)
    values (auth.uid(), who, 'kb_item_changed', 'kb_item', i.id::text,
            jsonb_build_object('title', i.title, 'status', i.status, 'version', i.version, 'allergen_check_cleared', v_clear));
  end if;
  return _kb_item_json(i, true) || jsonb_build_object('status', i.status);
end;
$$;

create or replace function public.kb_set_status(p_id uuid, p_status text) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare i kb_items; who text := current_display_name();
begin
  if not _kb_editor() then raise exception 'Only studio users can manage the knowledge centre.'; end if;
  if p_status not in ('published', 'draft', 'retired') then raise exception 'Unknown status.'; end if;
  select * into i from kb_items where id = p_id for update;
  if i.id is null then raise exception 'This item isn''t available any more.'; end if;
  if (p_status = 'published' or i.status = 'published') and not _kb_can_publish(i.section_id) then
    raise exception 'Only David or a content reviewer for this category can publish or take down items here.';
  end if;
  if p_status = 'published' and i.kind = 'page' and char_length(trim(i.body)) = 0 then
    raise exception 'Write the page before publishing it.';
  end if;
  if p_status = 'published' and i.kind = 'item' and coalesce(trim(i.item->>'description'), '') = '' then
    raise exception 'Write the description before publishing.';
  end if;
  update kb_items set status = p_status, updated_at = now(), updated_by = who,
    published_at = case when p_status = 'published' then now() else published_at end,
    published_by = case when p_status = 'published' then who else published_by end
  where id = p_id returning * into i;
  insert into audit_log (actor_id, actor, action, entity, entity_id, detail)
  values (auth.uid(), who, 'kb_item_' || p_status, 'kb_item', i.id::text, jsonb_build_object('title', i.title));
  return _kb_item_json(i, false) || jsonb_build_object('status', i.status);
end;
$$;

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
    where section_id = p_section and status = 'draft'
      and (kind = 'file' or (kind = 'page' and char_length(trim(body)) > 0)
           or (kind = 'item' and coalesce(trim(item->>'description'), '') <> ''))
    returning id)
  select count(*) into n from done;
  insert into audit_log (actor_id, actor, action, entity, entity_id, detail)
  values (auth.uid(), who, 'kb_section_published', 'kb_section', p_section, jsonb_build_object('items', n));
  return n;
end;
$$;

-- Record (or withdraw) the kitchen's allergen check for one item.
create or replace function public.kb_item_allergen_check(p_id uuid, p_checked boolean) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare i kb_items; who text := current_display_name();
begin
  if not is_allergen_checker() then
    raise exception 'Only someone marked as an allergen checker can record the kitchen check.';
  end if;
  select * into i from kb_items where id = p_id and kind = 'item' for update;
  if i.id is null or i.status = 'retired' then raise exception 'This item isn''t available any more.'; end if;
  if p_checked and coalesce(i.item->>'allergens', '') = '' and coalesce(i.item->>'dietary', '') = '' then
    raise exception 'Write the allergens (or "none") before recording the check.';
  end if;
  update kb_items set allergen_checked_at = case when p_checked then now() end,
                      allergen_checked_by = case when p_checked then who end
  where id = p_id returning * into i;
  insert into audit_log (actor_id, actor, action, entity, entity_id, detail)
  values (auth.uid(), who, case when p_checked then 'kb_allergens_checked' else 'kb_allergen_check_removed' end,
          'kb_item', i.id::text, jsonb_build_object('title', i.title, 'allergens', i.item->>'allergens', 'dietary', i.item->>'dietary'));
  return jsonb_build_object('allergen_checked_at', i.allergen_checked_at, 'allergen_checked_by', i.allergen_checked_by);
end;
$$;

-- Search also covers the template text (never the unchecked allergens).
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
        where i.status = 'published' and (i.title ilike pat or i.summary ilike pat or i.body ilike pat
          or (i.kind = 'item' and (coalesce(i.item->>'group', '') || ' ' || coalesce(i.item->>'description', '') || ' '
               || coalesce(i.item->>'ingredients', '') || ' ' || coalesce(i.item->>'method', '') || ' ' || coalesce(i.item->>'background', '') || ' '
               || coalesce(i.item->>'selling_points', '') || ' ' || coalesce(i.item->>'pairings', '')) ilike pat))
        order by (i.title ilike pat) desc, (i.summary ilike pat) desc, i.title limit 40) x), '[]'::jsonb),
    'cards', '[]'::jsonb);
end;
$$;

-- The admin imports a file of item drafts: a list of {section_id, title, summary, item}.
-- Titles already in that category are skipped, so a file can be imported twice safely.
create or replace function public.kb_import_items(p jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare x jsonb; who text := current_display_name(); added int := 0; skipped int := 0; base int; v_item jsonb;
begin
  if not is_admin() then raise exception 'Only David can import items.'; end if;
  if jsonb_typeof(p) <> 'array' or jsonb_array_length(p) = 0 then raise exception 'The file has no items in it.'; end if;
  if jsonb_array_length(p) > 500 then raise exception 'Import at most 500 items at a time.'; end if;
  for x in select * from jsonb_array_elements(p) loop
    if not exists (select 1 from kb_sections where id = x->>'section_id') then
      raise exception 'Unknown category "%" in the file.', x->>'section_id';
    end if;
    if char_length(trim(coalesce(x->>'title', ''))) not between 2 and 120 then
      raise exception 'An item in the file has no proper name.';
    end if;
    if exists (select 1 from kb_items where section_id = x->>'section_id' and title = trim(x->>'title') and status <> 'retired') then
      skipped := skipped + 1; continue;
    end if;
    v_item := _kb_clean_item(x->'item');
    select coalesce(max(sort), 0) into base from kb_items where section_id = x->>'section_id';
    insert into kb_items (section_id, kind, title, summary, item, status, sort, created_by, updated_by)
    values (x->>'section_id', 'item', trim(x->>'title'), left(coalesce(trim(x->>'summary'), ''), 300), v_item,
            'draft', base + 1, who, who);
    added := added + 1;
  end loop;
  insert into audit_log (actor_id, actor, action, entity, entity_id, detail)
  values (auth.uid(), who, 'kb_items_imported', 'kb_item', 'import', jsonb_build_object('added', added, 'skipped', skipped));
  return jsonb_build_object('added', added, 'skipped', skipped);
end;
$$;

revoke execute on function public.kb_item_allergen_check(uuid, boolean) from public, anon;
grant execute on function public.kb_item_allergen_check(uuid, boolean) to authenticated;
revoke execute on function public.kb_import_items(jsonb) from public, anon;
grant execute on function public.kb_import_items(jsonb) to authenticated;
revoke execute on function public._kb_clean_item(jsonb) from public, anon, authenticated;
revoke execute on function public._kb_staff_item(public.kb_items) from public, anon, authenticated;
