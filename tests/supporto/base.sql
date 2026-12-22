-- Parte del database creata a mano su Supabase prima delle migrazioni (struttura copiata dalla produzione, senza dati).
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;

create schema auth;
create function auth.jwt() returns jsonb language sql stable
as $$ select nullif(current_setting('request.jwt.claims', true), '')::jsonb $$;
create function auth.role() returns text language sql stable as $$ select auth.jwt() ->> 'role' $$;
grant usage on schema auth to anon, authenticated, service_role;

create schema storage;
create table storage.buckets (id text primary key, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text references storage.buckets(id),
  name text not null,
  unique (bucket_id, name)
);
insert into storage.buckets (id) values ('immobili');
alter table storage.objects enable row level security;
grant usage on schema storage to anon, authenticated, service_role;
grant all on storage.objects to anon, authenticated, service_role;

alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;

create table public.admin_users (id uuid primary key default gen_random_uuid(), email text unique, is_admin boolean not null default false);

create table public.immobili (
  id uuid primary key default gen_random_uuid(),
  titolo text not null,
  slug text not null unique,
  citta text,
  prezzo numeric,
  descrizione text,
  immaginecopertina text,
  featured boolean not null default false,
  pubblicato boolean not null default false,
  viste integer not null default 0,
  mq numeric,
  locali integer,
  created_at timestamptz not null default now(),
  stato text not null default 'disponibile',
  indirizzo text,
  lat numeric,
  lng numeric,
  posizione_approssimativa boolean not null default false,
  titolo_en text,
  descrizione_en text,
  tipo_contratto text not null default 'vendita' check (tipo_contratto in ('vendita', 'affitto')),
  mostra_posizione text not null default 'mappa',
  caratteristiche jsonb
);

create table public.immobili_foto (
  id uuid primary key default gen_random_uuid(),
  immobile_id uuid not null references public.immobili(id) on delete cascade,
  filename text not null,
  ordine integer not null default 0,
  created_at timestamp default now(),
  updated_at timestamp default now()
);
alter table public.immobili_foto enable row level security;

create table public.visite_sito (id bigserial primary key, path text, created_at timestamptz default now());

create function public.update_immobili_foto_timestamp() returns trigger language plpgsql
as $$ begin new.updated_at = now(); return new; end $$;
create trigger update_immobili_foto_timestamp_trigger before update on public.immobili_foto
  for each row execute function public.update_immobili_foto_timestamp();
create function public.rls_auto_enable() returns event_trigger language plpgsql security definer
as $$ begin end $$;

create policy "Admin possono aggiornare immobili" on public.immobili for update to authenticated
  using (exists (select 1 from public.admin_users where email = (auth.jwt() ->> 'email') and is_admin));
create policy "Admin possono eliminare immobili" on public.immobili for delete to authenticated
  using (exists (select 1 from public.admin_users where email = (auth.jwt() ->> 'email') and is_admin));
create policy "Admin possono inserire immobili" on public.immobili for insert to authenticated
  with check (exists (select 1 from public.admin_users where email = (auth.jwt() ->> 'email') and is_admin));

create policy "Allow admin delete immobili photos" on storage.objects for delete
  using (bucket_id = 'immobili' and (auth.jwt() ->> 'email') in (select email from public.admin_users where is_admin));
create policy "Allow admin upload immobili photos" on storage.objects for insert
  with check (bucket_id = 'immobili' and (auth.jwt() ->> 'email') in (select email from public.admin_users where is_admin));
