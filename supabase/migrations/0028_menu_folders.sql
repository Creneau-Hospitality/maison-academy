-- 0028 · Folders for the food and drinks menu templates (David, 23 December 2026).
-- Copyright © 2026 Creneau Hospitality. All rights reserved.
--
-- David: "arrange sub folders for the food menu and beverage menu for better
-- organization of each categories". Chosen with David: folders in the app, with the
-- menu sections kept inside each folder.
--   Food: Breakfast, Starters & sharing, Salads & sandwiches, Mains, Pizza & pasta,
--         Sides & sauces, Desserts.
--   Drinks: Cocktails, Mocktails & soft drinks, Wines, Beer & cider, Spirits.
--
--   * A template's folder is kept in kb_items.item ('folder'), like its menu section.
--   * Staff lists (kb_index) and the studio list carry the folder.
--   * The templates already in Food and Drinks are put in their folders and in menu
--     order (folder, then menu section, then their current order). Content, status,
--     versions and kitchen checks are not changed.

create or replace function public._kb_clean_item(p jsonb) returns jsonb
language plpgsql immutable as $$
declare
  t text; k text; v_out jsonb := '{}'::jsonb; arr jsonb; x jsonb;
  texts text[] := array['folder', 'group', 'description', 'ingredients', 'method', 'background', 'allergens', 'dietary'];
  lists text[] := array['selling_points', 'pairings', 'upsell', 'notes'];
begin
  p := coalesce(p, '{}'::jsonb);
  foreach k in array texts loop
    t := trim(coalesce(p->>k, ''));
    if char_length(t) > (case when k in ('group', 'folder') then 80 else 1500 end) then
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

create or replace function public._kb_item_json(i public.kb_items, p_body boolean) returns jsonb
language sql stable as $$
  select jsonb_build_object(
    'id', i.id, 'section_id', i.section_id, 'kind', i.kind, 'title', i.title, 'summary', i.summary,
    'file_path', i.file_path, 'file_name', i.file_name, 'file_type', i.file_type, 'file_bytes', i.file_bytes,
    'updated_at', coalesce(i.published_at, i.updated_at), 'version', i.version)
    || case when i.kind = 'item' then jsonb_build_object(
         'folder', i.item->>'folder', 'group', i.item->>'group', 'photo', i.item->>'photo',
         'allergen_checked', i.allergen_checked_at is not null) else '{}'::jsonb end
    || case when p_body then jsonb_build_object('body', i.body)
         || case when i.kind = 'item' then jsonb_build_object('item', _kb_staff_item(i)) else '{}'::jsonb end
       else '{}'::jsonb end;
$$;

revoke execute on function public._kb_clean_item(jsonb) from public, anon, authenticated;

-- Put the existing templates in their folders, in menu order.
do $m$
declare n int;
begin
  with map(sec, folder, fpos, grp, gpos) as (values
    ('food', 'Breakfast', 1, 'Breakfast – Omelets and Eggs', 1),
    ('food', 'Breakfast', 1, 'Breakfast – Benedicts', 2),
    ('food', 'Breakfast', 1, 'Breakfast – Traditional Breakfast', 3),
    ('food', 'Breakfast', 1, 'Breakfast – Healthy Section', 4),
    ('food', 'Breakfast', 1, 'Breakfast – Pancakes & Sweets', 5),
    ('food', 'Starters & sharing', 2, 'Sharing', 1),
    ('food', 'Starters & sharing', 2, 'Soups & Starters', 2),
    ('food', 'Salads & sandwiches', 3, 'Salads', 1),
    ('food', 'Salads & sandwiches', 3, 'Sandwiches and Toasts', 2),
    ('food', 'Mains', 4, 'Seasonal – Autumn Menu', 1),
    ('food', 'Mains', 4, 'Burgers', 2),
    ('food', 'Mains', 4, 'For the Love of Pork', 3),
    ('food', 'Mains', 4, 'Meat Specials', 4),
    ('food', 'Mains', 4, 'From the Farm', 5),
    ('food', 'Mains', 4, 'From the Sea', 6),
    ('food', 'Mains', 4, 'Mussels', 7),
    ('food', 'Mains', 4, 'Vegetarian', 8),
    ('food', 'Pizza & pasta', 5, 'Stone Baked Pizzas', 1),
    ('food', 'Pizza & pasta', 5, 'Sourdough and Crispy Pizzas', 2),
    ('food', 'Pizza & pasta', 5, 'Pasta', 3),
    ('food', 'Sides & sauces', 6, 'Sides', 1),
    ('food', 'Sides & sauces', 6, 'Sauces', 2),
    ('food', 'Desserts', 7, 'Desserts', 1),
    ('food', 'Desserts', 7, 'Sundaes (3 scoops)', 2),
    ('food', 'Desserts', 7, 'Sorbets and Ice Creams', 3),
    ('drinks', 'Cocktails', 1, 'Signature cocktails', 1),
    ('drinks', 'Cocktails', 1, 'Cocktails', 2),
    ('drinks', 'Cocktails', 1, 'Autumn espresso martinis', 3),
    ('drinks', 'Cocktails', 1, 'G&T speciality and premium', 4),
    ('drinks', 'Cocktails', 1, 'Sharing pitchers', 5),
    ('drinks', 'Cocktails', 1, 'Classics on request', 6),
    ('drinks', 'Mocktails & soft drinks', 2, 'Mocktails', 1),
    ('drinks', 'Mocktails & soft drinks', 2, 'Smoothies', 2),
    ('drinks', 'Mocktails & soft drinks', 2, 'Juices', 3),
    ('drinks', 'Wines', 3, 'Sparkling and Champagne', 1),
    ('drinks', 'Wines', 3, 'White wines', 2),
    ('drinks', 'Wines', 3, 'Rosé wines', 3),
    ('drinks', 'Wines', 3, 'Red wines', 4),
    ('drinks', 'Wines', 3, 'Dessert wine and port', 5),
    ('drinks', 'Beer & cider', 4, 'Draught beer and cider', 1),
    ('drinks', 'Beer & cider', 4, 'Bottled beer and cider', 2),
    ('drinks', 'Beer & cider', 4, 'Non-alcoholic beer', 3),
    ('drinks', 'Spirits', 5, 'Vodka', 1),
    ('drinks', 'Spirits', 5, 'Gin', 2),
    ('drinks', 'Spirits', 5, 'Rum', 3),
    ('drinks', 'Spirits', 5, 'Tequila and mezcal', 4),
    ('drinks', 'Spirits', 5, 'Single malt whisky', 5),
    ('drinks', 'Spirits', 5, 'Blended whisky', 6),
    ('drinks', 'Spirits', 5, 'Bourbon, Irish and Japanese whiskey', 7),
    ('drinks', 'Spirits', 5, 'Cognac', 8),
    ('drinks', 'Spirits', 5, 'Digestifs and aperitifs', 9)
  ), ranked as (
    select i.id, m.folder,
           (select coalesce(max(g.sort), 0) from kb_items g
             where g.section_id = i.section_id and g.kind <> 'item' and g.status <> 'retired')
           + row_number() over (partition by i.section_id
                                order by coalesce(m.fpos, 99), coalesce(m.gpos, 99), i.sort, i.title) as pos
      from kb_items i
      left join map m on m.sec = i.section_id and m.grp = i.item->>'group'
     where i.kind = 'item' and i.status <> 'retired' and i.section_id in ('food', 'drinks')
  )
  update kb_items i
     set item = case when r.folder is null then i.item else i.item || jsonb_build_object('folder', r.folder) end,
         sort = r.pos
    from ranked r
   where r.id = i.id;
  get diagnostics n = row_count;
  insert into audit_log (actor_id, actor, action, entity, entity_id, detail)
  values (null, 'Migration 0028 (David)', 'kb_items_foldered', 'kb_item', 'menu', jsonb_build_object('items', n));
end;
$m$;
