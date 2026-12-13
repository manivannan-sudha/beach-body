-- Beach Body cloud sync (applied as migration beach_body_sync).
-- Tables live in schema bb, which the API does not expose. The app reaches them only through
-- the public bb_* functions, and only with its device sync key; only a hash of that key is stored.
create schema if not exists bb;
revoke all on schema bb from public, anon, authenticated;

create sequence bb.seq;

create table bb.docs (
  k   text primary key check (k ~ '^(days|workouts|measures|config)/[A-Za-z0-9_.~:@+-]{1,120}$'),
  v   jsonb,                         -- null once deleted
  t   bigint not null,               -- edit time in ms; the newest edit wins
  seq bigint not null default nextval('bb.seq'),
  src text not null default 'app'    -- 'app' or 'claude'
);
create index docs_seq on bb.docs (seq);

create table bb.photos (
  id   text primary key check (id ~ '^[A-Za-z0-9_.~:@+-]{1,120}$'),
  mime text not null check (mime in ('image/jpeg', 'image/png', 'image/webp')),
  data text not null,                -- base64
  bytes int not null,
  seq  bigint not null default nextval('bb.seq'),
  created_at timestamptz not null default now()
);
create index photos_seq on bb.photos (seq);

create table bb.keys (
  hash bytea primary key,            -- sha256 of the key; the key itself is never stored
  kind text not null check (kind in ('device', 'reader')),
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  last_used timestamptz
);

alter table bb.docs enable row level security;
alter table bb.photos enable row level security;
alter table bb.keys enable row level security;

create or replace function bb.ok(p_key text, p_reader boolean default false) returns boolean
language plpgsql security definer set search_path = '' as $$
declare h bytea;
begin
  if p_key is null or length(p_key) < 32 or length(p_key) > 200 then return false; end if;
  h := sha256(convert_to(p_key, 'UTF8'));
  update bb.keys set last_used = now()
   where hash = h and (kind = 'device' or (p_reader and kind = 'reader' and expires_at > now()));
  return found;
end $$;

-- Deep merge for objects; anything else is replaced.
create or replace function bb.merge(a jsonb, b jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(a) = 'object' and jsonb_typeof(b) = 'object' then
    (select coalesce(jsonb_object_agg(s.k,
        case when a ? s.k and b ? s.k then bb.merge(a -> s.k, b -> s.k) when b ? s.k then b -> s.k else a -> s.k end), '{}'::jsonb)
       from (select jsonb_object_keys(a) as k union select jsonb_object_keys(b)) s)
  else b end
$$;

-- For Claude, from SQL: replace or patch a doc. The app picks it up on its next sync.
create or replace function bb.put(p_k text, p_v jsonb) returns jsonb
language sql set search_path = '' as $$
  insert into bb.docs as x (k, v, t, src)
  values (p_k, p_v, (extract(epoch from clock_timestamp()) * 1000)::bigint, 'claude')
  on conflict (k) do update set v = excluded.v, t = greatest(excluded.t, x.t + 1), src = 'claude', seq = nextval('bb.seq')
  returning v
$$;

create or replace function bb.patch(p_k text, p_patch jsonb) returns jsonb
language sql set search_path = '' as $$
  select bb.put(p_k, bb.merge(coalesce((select v from bb.docs where k = p_k), '{}'::jsonb), p_patch))
$$;

-- First device to turn sync on registers its key. Later calls must use that same key.
create or replace function public.bb_claim(p_key text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare h bytea;
begin
  if p_key is null or length(p_key) < 32 or length(p_key) > 200 then
    raise exception 'bad key' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(81726354);
  h := sha256(convert_to(p_key, 'UTF8'));
  if exists (select 1 from bb.keys where kind = 'device') then
    if exists (select 1 from bb.keys where kind = 'device' and hash = h) then
      return jsonb_build_object('ok', true, 'linked', true);
    end if;
    raise exception 'sync is already set up with another key' using errcode = '42501';
  end if;
  insert into bb.keys (hash, kind) values (h, 'device');
  return jsonb_build_object('ok', true, 'linked', false);
end $$;

-- Push changed docs (newest edit wins), then return every doc changed after p_since.
create or replace function public.bb_sync(p_key text, p_since bigint default 0, p_docs jsonb default '[]'::jsonb, p_photo_dels jsonb default '[]'::jsonb)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare d jsonb; out_docs jsonb; cur bigint;
begin
  if not bb.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  if jsonb_typeof(p_docs) <> 'array' or jsonb_array_length(p_docs) > 500 then raise exception 'bad docs' using errcode = '22023'; end if;
  if jsonb_typeof(p_photo_dels) <> 'array' then raise exception 'bad photo list' using errcode = '22023'; end if;
  for d in select * from jsonb_array_elements(p_docs) loop
    insert into bb.docs as x (k, v, t, src)
    values (d ->> 'k', case when jsonb_typeof(d -> 'v') = 'object' then d -> 'v' else null end, (d ->> 't')::bigint, 'app')
    on conflict (k) do update set v = excluded.v, t = excluded.t, src = 'app', seq = nextval('bb.seq')
      where x.t < excluded.t;
  end loop;
  delete from bb.photos where id in (select jsonb_array_elements_text(p_photo_dels));
  select greatest(coalesce((select max(seq) from bb.docs), 0), coalesce((select max(seq) from bb.photos), 0)) into cur;
  select coalesce(jsonb_agg(jsonb_build_object('k', k, 'v', v, 't', t, 'src', src) order by seq), '[]'::jsonb)
    into out_docs from bb.docs where seq > coalesce(p_since, 0) and seq <= cur;
  return jsonb_build_object('seq', cur, 'docs', out_docs);
end $$;

create or replace function public.bb_photo_put(p_key text, p_id text, p_mime text, p_data text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not bb.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_data is null or length(p_data) > 12000000 then raise exception 'photo too large' using errcode = '22023'; end if;
  insert into bb.photos (id, mime, data, bytes) values (p_id, p_mime, p_data, (length(p_data) * 3) / 4)
  on conflict (id) do nothing;
  return true;
end $$;

-- Device keys, or a short-lived reader key Claude makes for itself to look at check-in photos.
create or replace function public.bb_photo_get(p_key text, p_id text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  if not bb.ok(p_key, true) then raise exception 'not allowed' using errcode = '42501'; end if;
  select mime, data into r from bb.photos where id = p_id;
  if not found then return null; end if;
  return jsonb_build_object('mime', r.mime, 'data', r.data);
end $$;

revoke all on all tables in schema bb from public, anon, authenticated;
revoke all on all sequences in schema bb from public, anon, authenticated;
revoke all on all functions in schema bb from public, anon, authenticated;
revoke all on function public.bb_claim(text) from public, anon, authenticated;
revoke all on function public.bb_sync(text, bigint, jsonb, jsonb) from public, anon, authenticated;
revoke all on function public.bb_photo_put(text, text, text, text) from public, anon, authenticated;
revoke all on function public.bb_photo_get(text, text) from public, anon, authenticated;
grant execute on function public.bb_claim(text) to anon;
grant execute on function public.bb_sync(text, bigint, jsonb, jsonb) to anon;
grant execute on function public.bb_photo_put(text, text, text, text) to anon;
grant execute on function public.bb_photo_get(text, text) to anon;
