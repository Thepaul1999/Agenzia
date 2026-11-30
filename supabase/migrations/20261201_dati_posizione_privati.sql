-- Indirizzo e coordinate non devono essere raggiungibili dall'esterno quando non vanno mostrati.
-- I visitatori leggono solo la vista immobili_pubblici; la tabella immobili e riservata all'admin.
-- La vista gira con i permessi del proprietario di proposito (Supabase la segnala come "security definer view").
-- ATTENZIONE: una nuova colonna di immobili va aggiunta anche qui per comparire sul sito pubblico.

create or replace view public.immobili_pubblici with (security_barrier = true) as
select id, titolo, titolo_en, slug,
  case when mostra_posizione = 'nascosta' then null else citta end as citta,
  prezzo, descrizione, descrizione_en, immaginecopertina, featured, pubblicato, stato, tipo_contratto,
  mq, locali, viste, created_at, caratteristiche, mostra_posizione, posizione_approssimativa,
  case when mostra_posizione = 'mappa' and not posizione_approssimativa then indirizzo end as indirizzo,
  case when mostra_posizione = 'mappa' then case when posizione_approssimativa then round(lat, 2) else lat end end as lat,
  case when mostra_posizione = 'mappa' then case when posizione_approssimativa then round(lng, 2) else lng end end as lng
from public.immobili
where pubblicato;
revoke all on public.immobili_pubblici from anon, authenticated;
grant select on public.immobili_pubblici to anon, authenticated;

drop policy if exists "Lettura foto di immobili pubblicati" on public.immobili_foto;
create policy "Lettura foto di immobili pubblicati" on public.immobili_foto for select to anon, authenticated
  using (exists (select 1 from public.immobili_pubblici v where v.id = immobile_id));

-- Da applicare quando il sito che legge la vista e online.
drop policy if exists "Lettura immobili pubblicati" on public.immobili;
revoke all on public.immobili from anon;

-- Le foto restano visibili dal loro indirizzo (bucket pubblico), ma l'elenco dei file e solo per l'admin.
drop policy if exists "Allow public read immobili photos" on storage.objects;
drop policy if exists "Admin elencano le foto" on storage.objects;
create policy "Admin elencano le foto" on storage.objects for select to authenticated
  using (bucket_id = 'immobili' and exists (select 1 from public.admin_users a where a.email = (auth.jwt() ->> 'email') and a.is_admin));
