-- Sicurezza: accende la Row Level Security dove mancava.
-- Visitatori: solo lettura di immobili e foto pubblicati. Admin: tutto.

-- admin_users: ognuno legge solo la propria riga; le scritture passano dal server (service role).
alter table public.admin_users enable row level security;
drop policy if exists "Lettura propria riga admin" on public.admin_users;
create policy "Lettura propria riga admin" on public.admin_users
  for select to authenticated
  using (email = (auth.jwt() ->> 'email'));
revoke insert, update, delete on public.admin_users from anon, authenticated;

-- immobili (le regole di inserimento/modifica/cancellazione solo-admin esistono gia)
drop policy if exists "Lettura immobili pubblicati" on public.immobili;
create policy "Lettura immobili pubblicati" on public.immobili
  for select to anon, authenticated
  using (pubblicato = true);
drop policy if exists "Admin leggono tutti gli immobili" on public.immobili;
create policy "Admin leggono tutti gli immobili" on public.immobili
  for select to authenticated
  using (exists (select 1 from public.admin_users a where a.email = (auth.jwt() ->> 'email') and a.is_admin));
alter table public.immobili enable row level security;

-- immobili_foto: RLS accesa senza regole, quindi le foto della galleria non si potevano salvare ne leggere.
drop policy if exists "Lettura foto di immobili pubblicati" on public.immobili_foto;
create policy "Lettura foto di immobili pubblicati" on public.immobili_foto
  for select to anon, authenticated
  using (exists (select 1 from public.immobili i where i.id = immobile_id and i.pubblicato));
drop policy if exists "Admin gestiscono le foto" on public.immobili_foto;
create policy "Admin gestiscono le foto" on public.immobili_foto
  for all to authenticated
  using (exists (select 1 from public.admin_users a where a.email = (auth.jwt() ->> 'email') and a.is_admin))
  with check (exists (select 1 from public.admin_users a where a.email = (auth.jwt() ->> 'email') and a.is_admin));

-- visite_sito: chiunque registra una visita, solo l'admin le legge.
drop policy if exists "Registrazione visite" on public.visite_sito;
create policy "Registrazione visite" on public.visite_sito
  for insert to anon, authenticated
  with check (char_length(path) <= 300);
drop policy if exists "Admin leggono le visite" on public.visite_sito;
create policy "Admin leggono le visite" on public.visite_sito
  for select to authenticated
  using (exists (select 1 from public.admin_users a where a.email = (auth.jwt() ->> 'email') and a.is_admin));
alter table public.visite_sito enable row level security;

-- Contatore visite: i visitatori non possono piu modificare gli immobili, quindi passa da questa funzione.
create or replace function public.increment_viste(immobile_id uuid)
returns void language sql security definer set search_path = ''
as $$ update public.immobili set viste = viste + 1 where id = increment_viste.immobile_id and pubblicato $$;
grant execute on function public.increment_viste(uuid) to anon, authenticated;

alter function public.update_immobili_foto_timestamp() set search_path = '';
revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
revoke truncate, references, trigger on all tables in schema public from anon, authenticated;

-- Foto: solo immagini, massimo 10 MB.
update storage.buckets
set file_size_limit = 10485760,
    allowed_mime_types = array['image/jpeg','image/png','image/webp','image/heic','image/heif']
where id = 'immobili';
