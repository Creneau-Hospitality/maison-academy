-- 0025 · Knowledge centre (David, 22 December 2026).
-- Copyright © 2026 Creneau Hospitality. All rights reserved.
--
-- One place where every signed-in staff member can read and study the training
-- material, by category:
--   * sections: the six card tracks to start with; the admin can add more.
--   * items: pages written in the studio, or files uploaded to it (PDF, photos,
--     short videos), each in one section. Draft until published.
--   * the live cards of a section's track, shown as study pages by sub-topic.
-- Who does what:
--   * staff: read published items and live cards (all sections, all roles).
--   * admin, content reviewers and venue managers: write pages, upload files, save drafts.
--   * publish: the admin, or a content reviewer for that section's track.
--   * add or rename sections: the admin.
-- Files sit in a private storage bucket ("knowledge"): staff can open a file only
-- while its item is published, through a link that runs out after an hour.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table if not exists public.kb_sections (
  id         text primary key check (id ~ '^[a-z0-9-]{2,40}$'),
  name       text not null check (char_length(trim(name)) between 2 and 60),
  intro      text not null default '' check (char_length(intro) <= 300),
  track_id   text references public.tracks(id),          -- its cards appear as study pages
  sort       int  not null default 0,
  active     boolean not null default true,
  created_at timestamptz not null default now()
);

insert into public.kb_sections (id, name, track_id, sort)
select t.id, t.name, t.id, t.sort from public.tracks t
on conflict (id) do nothing;

create table if not exists public.kb_items (
  id           uuid primary key default gen_random_uuid(),
  section_id   text not null references public.kb_sections(id),
  kind         text not null check (kind in ('page', 'file')),
  title        text not null check (char_length(trim(title)) between 2 and 120),
  summary      text not null default '' check (char_length(summary) <= 300),
  body         text not null default '' check (char_length(body) <= 60000),
  file_path    text unique,
  file_name    text,
  file_type    text,
  file_bytes   bigint check (file_bytes is null or file_bytes between 1 and 52428800),
  status       text not null default 'draft' check (status in ('draft', 'published', 'retired')),
  sort         int  not null default 0,
  version      int  not null default 1,
  created_at   timestamptz not null default now(),
  created_by   text,
  updated_at   timestamptz not null default now(),
  updated_by   text,
  published_at timestamptz,
  published_by text,
  constraint kb_file_has_path check (kind <> 'file' or (file_path is not null and file_type is not null)),
  constraint kb_page_has_text check (kind <> 'page' or status <> 'published' or char_length(trim(body)) > 0),
  constraint kb_file_type_ok check (file_type is null or file_type in
    ('application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'video/mp4'))
);
create index if not exists kb_items_section on public.kb_items (section_id, status, sort);

alter table public.kb_sections enable row level security;
alter table public.kb_items    enable row level security;
revoke all on public.kb_sections, public.kb_items from anon, authenticated;
-- No direct table access: everything goes through the functions below.

-- ---------------------------------------------------------------------------
-- Who may do what
-- ---------------------------------------------------------------------------
create or replace function public._kb_editor() returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin() or public.is_content_user() or exists (
    select 1 from user_roles r join app_users u using (user_id)
    where r.user_id = auth.uid() and r.role = 'venue_manager' and u.active
  );
$$;

create or replace function public._kb_can_publish(p_section text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin() or coalesce((
    select s.track_id is not null and public.is_reviewer_for(s.track_id)
    from kb_sections s where s.id = p_section), false);
$$;

-- Signed-in staff member, without stopping (for the storage rule).
create or replace function public._kb_is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from staff where user_id = auth.uid() and active);
$$;

-- May the signed-in person open this stored file? Studio users: any file.
-- Staff: only a file whose item is published.
create or replace function public._kb_file_open(p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select public._kb_editor() or (public._kb_is_staff() and exists (
    select 1 from kb_items i where i.file_path = p_name and i.status = 'published'));
$$;

-- Staff, or anyone with a studio role, may read.
create or replace function public._kb_reader() returns boolean
language plpgsql stable security definer set search_path = public as $$
begin
  if public._kb_editor() then return true; end if;
  perform public._me();          -- stops with not_staff / login_expired
  return true;
end;
$$;

-- ---------------------------------------------------------------------------
-- File storage: private bucket, 50 MB a file, PDF / photos / MP4 only
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('knowledge', 'knowledge', false, 52428800,
        array['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'video/mp4'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists kb_files_read   on storage.objects;
drop policy if exists kb_files_add    on storage.objects;
drop policy if exists kb_files_change on storage.objects;
drop policy if exists kb_files_remove on storage.objects;

create policy kb_files_read on storage.objects for select to authenticated
  using (bucket_id = 'knowledge' and public._kb_file_open(name));
create policy kb_files_add on storage.objects for insert to authenticated
  with check (bucket_id = 'knowledge' and public._kb_editor());
create policy kb_files_change on storage.objects for update to authenticated
  using (bucket_id = 'knowledge' and public._kb_editor());
create policy kb_files_remove on storage.objects for delete to authenticated
  using (bucket_id = 'knowledge' and public._kb_editor());

-- ---------------------------------------------------------------------------
-- Staff side (and managers, who can read too)
-- ---------------------------------------------------------------------------
create or replace function public._kb_item_json(i public.kb_items, p_body boolean) returns jsonb
language sql stable as $$
  select jsonb_build_object(
    'id', i.id, 'section_id', i.section_id, 'kind', i.kind, 'title', i.title, 'summary', i.summary,
    'file_path', i.file_path, 'file_name', i.file_name, 'file_type', i.file_type, 'file_bytes', i.file_bytes,
    'updated_at', coalesce(i.published_at, i.updated_at), 'version', i.version)
    || case when p_body then jsonb_build_object('body', i.body) else '{}'::jsonb end;
$$;

-- Every section with its published items and its card sub-topics.
create or replace function public.kb_index() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform _kb_reader();
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', s.id, 'name', s.name, 'intro', s.intro,
      'items', coalesce((select jsonb_agg(_kb_item_json(i, false) order by i.sort, i.title)
                         from kb_items i where i.section_id = s.id and i.status = 'published'), '[]'::jsonb),
      'units', coalesce((select jsonb_agg(jsonb_build_object('id', u.id, 'name', u.name, 'cards', n) order by u.sort, u.name)
                         from (select u.id, u.name, u.sort, count(c.*) n from units u
                               join cards c on c.unit_id = u.id and c.status = 'live'
                               where u.track_id = s.track_id group by u.id, u.name, u.sort) u), '[]'::jsonb)
    ) order by s.sort, s.name)
    from kb_sections s where s.active), '[]'::jsonb);
end;
$$;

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
    'section', (select name from kb_sections where id = i.section_id));
end;
$$;

-- The live cards of one sub-topic, with their answers, for studying.
create or replace function public.kb_unit_cards(p_unit text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare ids text[]; u units;
begin
  perform _kb_reader();
  select * into u from units where id = p_unit;
  if u.id is null then raise exception 'This topic isn''t available any more.'; end if;
  select array_agg(id order by level, id) into ids from cards where unit_id = p_unit and status = 'live';
  return jsonb_build_object('unit', jsonb_build_object('id', u.id, 'name', u.name,
      'section', (select name from kb_sections where track_id = u.track_id order by sort limit 1),
      'section_id', (select id from kb_sections where track_id = u.track_id order by sort limit 1)),
    'cards', _cards_json(coalesce(ids, '{}')));
end;
$$;

-- Search titles, summaries and page text of published items, and live cards.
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
        order by (i.title ilike pat) desc, i.title limit 30) x), '[]'::jsonb),
    'cards', coalesce((select jsonb_agg(x.j) from (
        select jsonb_build_object('id', c.id, 'unit_id', c.unit_id, 'unit', u.name, 'prompt', c.prompt) j
        from cards c join units u on u.id = c.unit_id
        where c.status = 'live' and (c.prompt ilike pat or c.explanation ilike pat or c.answer::text ilike pat)
        order by c.id limit 30) x), '[]'::jsonb));
end;
$$;

-- ---------------------------------------------------------------------------
-- Studio side
-- ---------------------------------------------------------------------------
create or replace function public.kb_admin() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _kb_editor() then raise exception 'Only studio users can manage the knowledge centre.'; end if;
  return jsonb_build_object(
    'admin', is_admin(),
    'sections', coalesce((select jsonb_agg(jsonb_build_object(
        'id', s.id, 'name', s.name, 'intro', s.intro, 'track_id', s.track_id, 'sort', s.sort, 'active', s.active,
        'can_publish', _kb_can_publish(s.id),
        'live_cards', (select count(*) from cards c where c.track_id = s.track_id and c.status = 'live'))
      order by s.sort, s.name) from kb_sections s), '[]'::jsonb),
    'items', coalesce((select jsonb_agg(_kb_item_json(i, false) || jsonb_build_object(
        'status', i.status, 'sort', i.sort, 'updated_by', i.updated_by, 'published_by', i.published_by,
        'chars', char_length(i.body)) order by i.section_id, i.sort, i.title)
      from kb_items i where i.status <> 'retired'), '[]'::jsonb));
end;
$$;

-- Create or change an item. A change by someone who can't publish that section
-- puts a published item back to draft, so it is checked again.
create or replace function public.kb_save_item(p jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  i kb_items; v_id uuid := nullif(p->>'id', '')::uuid; v_sec text := p->>'section_id';
  v_publish boolean := coalesce((p->>'publish')::boolean, false); who text := current_display_name();
  v_kind text := coalesce(p->>'kind', 'page');
begin
  if not _kb_editor() then raise exception 'Only studio users can manage the knowledge centre.'; end if;
  if not exists (select 1 from kb_sections where id = v_sec) then raise exception 'Choose a category.'; end if;
  if v_publish and not _kb_can_publish(v_sec) then
    raise exception 'Only David or a content reviewer for this category can publish here. Save it as a draft.';
  end if;
  if v_kind = 'file' and coalesce(p->>'file_path', '') !~ '^[a-z0-9-]{2,40}/[0-9a-f-]{36}\.[a-z0-9]{2,5}$' then
    raise exception 'Upload the file again.';
  end if;

  if v_id is null then
    insert into kb_items (section_id, kind, title, summary, body, file_path, file_name, file_type, file_bytes,
                          status, sort, created_by, updated_by, published_at, published_by)
    values (v_sec, v_kind, trim(p->>'title'), coalesce(trim(p->>'summary'), ''), coalesce(p->>'body', ''),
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
    update kb_items set
      section_id = v_sec, title = trim(p->>'title'), summary = coalesce(trim(p->>'summary'), ''),
      body = coalesce(p->>'body', ''),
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
    values (auth.uid(), who, 'kb_item_changed', 'kb_item', i.id::text, jsonb_build_object('title', i.title, 'status', i.status, 'version', i.version));
  end if;
  return _kb_item_json(i, true) || jsonb_build_object('status', i.status);
end;
$$;

-- publish / draft (unpublish) / retired (removed from the knowledge centre)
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
  update kb_items set status = p_status, updated_at = now(), updated_by = who,
    published_at = case when p_status = 'published' then now() else published_at end,
    published_by = case when p_status = 'published' then who else published_by end
  where id = p_id returning * into i;
  insert into audit_log (actor_id, actor, action, entity, entity_id, detail)
  values (auth.uid(), who, 'kb_item_' || p_status, 'kb_item', i.id::text, jsonb_build_object('title', i.title));
  return _kb_item_json(i, false) || jsonb_build_object('status', i.status);
end;
$$;

-- Move an item up or down within its section.
create or replace function public.kb_move_item(p_id uuid, p_dir int) returns void
language plpgsql volatile security definer set search_path = public as $$
declare i kb_items; o kb_items;
begin
  if not _kb_editor() then raise exception 'Only studio users can manage the knowledge centre.'; end if;
  select * into i from kb_items where id = p_id;
  if i.id is null then return; end if;
  select * into o from kb_items where section_id = i.section_id and status <> 'retired' and id <> i.id
    and (case when p_dir < 0 then (sort, title) < (i.sort, i.title) else (sort, title) > (i.sort, i.title) end)
    order by case when p_dir < 0 then sort end desc, case when p_dir < 0 then title end desc,
             case when p_dir >= 0 then sort end, case when p_dir >= 0 then title end
    limit 1;
  if o.id is null then return; end if;
  update kb_items set sort = o.sort where id = i.id;
  update kb_items set sort = i.sort where id = o.id;
  if i.sort = o.sort then update kb_items set sort = sort + p_dir where id = i.id; end if;
end;
$$;

-- Add or change a section (admin).
create or replace function public.kb_save_section(p jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare s kb_sections; v_id text := p->>'id'; v_name text := trim(p->>'name'); who text := current_display_name();
begin
  if not is_admin() then raise exception 'Only David can add or change categories.'; end if;
  if v_name is null or char_length(v_name) < 2 then raise exception 'Give the category a name.'; end if;
  if v_id is null or v_id = '' then
    v_id := trim(both '-' from regexp_replace(lower(v_name), '[^a-z0-9]+', '-', 'g'));
    v_id := left(v_id, 32);
    if char_length(v_id) < 2 then v_id := 'section'; end if;
    while exists (select 1 from kb_sections where id = v_id) loop v_id := left(v_id, 32) || '-' || floor(random() * 90 + 10)::int; end loop;
    insert into kb_sections (id, name, intro, sort)
    values (v_id, v_name, coalesce(trim(p->>'intro'), ''), coalesce((select max(sort) + 1 from kb_sections), 1))
    returning * into s;
  else
    update kb_sections set name = v_name, intro = coalesce(trim(p->>'intro'), intro),
      active = coalesce((p->>'active')::boolean, active)
    where id = v_id returning * into s;
    if s.id is null then raise exception 'That category isn''t there any more.'; end if;
  end if;
  insert into audit_log (actor_id, actor, action, entity, entity_id, detail)
  values (auth.uid(), who, 'kb_section_saved', 'kb_section', s.id, jsonb_build_object('name', s.name, 'active', s.active));
  return to_jsonb(s);
end;
$$;

create or replace function public.kb_move_section(p_id text, p_dir int) returns void
language plpgsql volatile security definer set search_path = public as $$
declare s kb_sections; o kb_sections;
begin
  if not is_admin() then raise exception 'Only David can add or change categories.'; end if;
  select * into s from kb_sections where id = p_id;
  select * into o from kb_sections where id <> p_id
    and (case when p_dir < 0 then sort < s.sort else sort > s.sort end)
    order by case when p_dir < 0 then sort end desc, case when p_dir >= 0 then sort end limit 1;
  if o.id is null then return; end if;
  update kb_sections set sort = o.sort where id = s.id;
  update kb_sections set sort = s.sort where id = o.id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Who can call what
-- ---------------------------------------------------------------------------
revoke execute on function public._kb_editor(), public._kb_can_publish(text), public._kb_is_staff(), public._kb_file_open(text), public._kb_reader(),
  public._kb_item_json(public.kb_items, boolean) from public, anon;
grant execute on function public._kb_editor(), public._kb_can_publish(text), public._kb_is_staff(), public._kb_file_open(text)
  to authenticated;      -- used inside the storage rules
revoke execute on function public._kb_reader(), public._kb_item_json(public.kb_items, boolean) from authenticated;

revoke execute on function public.kb_index(), public.kb_item(uuid), public.kb_unit_cards(text), public.kb_search(text),
  public.kb_admin(), public.kb_save_item(jsonb), public.kb_set_status(uuid, text), public.kb_move_item(uuid, int),
  public.kb_save_section(jsonb), public.kb_move_section(text, int) from public, anon;
grant execute on function public.kb_index(), public.kb_item(uuid), public.kb_unit_cards(text), public.kb_search(text),
  public.kb_admin(), public.kb_save_item(jsonb), public.kb_set_status(uuid, text), public.kb_move_item(uuid, int),
  public.kb_save_section(jsonb), public.kb_move_section(text, int) to authenticated;
