import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createClient } from '@supabase/supabase-js'
import sharp from 'sharp'
import { avviaSito } from './supporto/sito'
import { CHIAVE_PUBBLICA } from './supporto/finto-supabase'

/** Valori riconoscibili: se uno di questi arriva al visitatore, la posizione è trapelata. */
const VIA = 'Via Segretissima 77'
const LAT = 45.036987
const LNG = 11.738261
const PAESE = 'Borgofinto'
const SEGRETI = [VIA, 'Segretissima', '45.03', '45.04', '11.73', '11.74']

/** Quali valori compaiono nel testo (così un errore dice il valore, non stampa tutta la pagina). */
const presenti = (testo: string, valori: string[]) => valori.filter(v => testo.includes(v))

let sito: Awaited<ReturnType<typeof avviaSito>>

beforeAll(async () => {
  sito = await avviaSito()
})
afterAll(() => sito?.ferma())
beforeEach(async () => {
  sito.supabase.guasti.clear()
  sito.supabase.file.clear()
  await sito.supabase.db.exec('delete from public.immobili; delete from storage.objects;')
})

async function creaAnnuncio(campi: Record<string, unknown> = {}) {
  const dati = {
    titolo: 'Cascina di prova', slug: 'cascina-di-prova', citta: PAESE, prezzo: 100000, mq: 120, locali: 4,
    descrizione: 'Descrizione di prova', pubblicato: true, featured: true, indirizzo: VIA, lat: LAT, lng: LNG,
    posizione_approssimativa: false, mostra_posizione: 'mappa', ...campi,
  }
  const chiavi = Object.keys(dati)
  const { rows } = await sito.supabase.db.query<{ id: string }>(
    `insert into public.immobili (${chiavi.join(',')}) values (${chiavi.map((_, i) => `$${i + 1}`).join(',')}) returning id`,
    Object.values(dati),
  )
  return rows[0].id
}

async function leggi(id: string) {
  const { rows } = await sito.supabase.db.query<Record<string, unknown>>('select * from public.immobili where id = $1', [id])
  return { ...rows[0], lat: Number(rows[0].lat), lng: Number(rows[0].lng) } as Record<string, unknown> & { lat: number; lng: number }
}

async function galleria(id: string) {
  const { rows } = await sito.supabase.db.query<{ filename: string }>(
    'select filename from public.immobili_foto where immobile_id = $1 order by ordine', [id])
  return rows.map(r => r.filename)
}

async function mettiFoto(id: string, copertina: string, altre: string[]) {
  const { db, file } = sito.supabase
  await db.query('update public.immobili set immaginecopertina = $1 where id = $2', [copertina, id])
  for (const [i, f] of altre.entries()) {
    await db.query('insert into public.immobili_foto (immobile_id, filename, ordine) values ($1, $2, $3)', [id, f, i])
  }
  for (const f of new Set([copertina, ...altre])) {
    await db.query(`insert into storage.objects (bucket_id, name) values ('immobili', $1)`, [f])
    file.set(f, Buffer.from('foto'))
  }
}

const admin = (percorso: string, init: RequestInit = {}) =>
  fetch(sito.url + percorso, { ...init, headers: { ...init.headers, cookie: sito.cookieAdmin } })

const riordina = (id: string, order: string[]) =>
  admin(`/api/admin/immobili/${id}/photos/sync-layout`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ order }),
  })

function modulo(campi: Record<string, string> = {}) {
  const fd = new FormData()
  const base = {
    titolo: 'Cascina di prova', citta: PAESE, prezzo: '100000', mq: '120', locali: '4', indirizzo: VIA,
    pubblicato: 'true', featured: 'true', stato: 'disponibile', tipo_contratto: 'vendita',
    posizione_approssimativa: 'false', mostra_posizione: 'mappa', lat: String(LAT), lng: String(LNG),
  }
  for (const [k, v] of Object.entries({ ...base, ...campi })) fd.append(k, v)
  return fd
}
const salva = (id: string, campi?: Record<string, string>) =>
  admin(`/api/admin/immobili/${id}`, { method: 'PATCH', body: modulo(campi) })

/** Tutto quello che un visitatore può scaricare: pagina, dati per il browser (RSC) e API pubbliche. */
async function tuttoPerIlVisitatore(id: string) {
  const pagine = ['/immobili/cascina-di-prova', '/immobili', '/immobili?view=mappa', '/immobili?q=cascina', '/home', '/sitemap.xml']
  const testi: string[] = []
  for (const p of pagine) {
    for (const headers of [{}, { RSC: '1' }, { cookie: 'lang=en' }] as Record<string, string>[]) {
      const r = await fetch(sito.url + p, { headers })
      expect(r.status, p).toBe(200)
      testi.push(await r.text())
    }
  }
  for (const p of [`/api/immobili/${id}/photos`, `/api/admin/immobili/${id}`, '/api/admin/immobili']) {
    testi.push(await (await fetch(sito.url + p)).text())
  }
  const { data } = await createClient(sito.supabase.url, CHIAVE_PUBBLICA).from('immobili_pubblici').select('*')
  expect(data).toHaveLength(1)
  testi.push(JSON.stringify(data))
  return testi.join('\n')
}

describe('posizione vista dal visitatore', () => {
  it('controllo: con «Mappa» esatta indirizzo e coordinate ci sono (il test sa trovarli)', async () => {
    const tutto = await tuttoPerIlVisitatore(await creaAnnuncio())
    const attesi = [VIA, String(LAT), String(LNG), PAESE]
    expect(presenti(tutto, attesi)).toEqual(attesi)
  })

  it('«Paese»: si vede il paese, mai indirizzo o coordinate', async () => {
    const tutto = await tuttoPerIlVisitatore(await creaAnnuncio({ mostra_posizione: 'paese' }))
    expect(presenti(tutto, [PAESE])).toEqual([PAESE])
    expect(presenti(tutto, SEGRETI)).toEqual([])
  })

  it('«Niente»: non arriva nemmeno il paese', async () => {
    const tutto = await tuttoPerIlVisitatore(await creaAnnuncio({ mostra_posizione: 'nascosta' }))
    expect(presenti(tutto, ['Cascina di prova', PAESE, ...SEGRETI])).toEqual(['Cascina di prova'])
  })

  it('«Niente»: cercando il paese l’annuncio non viene fuori', async () => {
    await creaAnnuncio({ mostra_posizione: 'nascosta' })
    const trovati = await (await fetch(`${sito.url}/immobili?q=${PAESE}`)).text()
    expect(presenti(trovati, ['cascina-di-prova'])).toEqual([])
  })

  it('«Mappa» approssimativa: niente indirizzo, coordinate solo arrotondate', async () => {
    const tutto = await tuttoPerIlVisitatore(await creaAnnuncio({ posizione_approssimativa: true }))
    expect(presenti(tutto, [VIA, String(LAT), String(LNG)])).toEqual([])
  })

  it('la tabella completa non si legge senza essere admin', async () => {
    await creaAnnuncio({ mostra_posizione: 'nascosta' })
    const { data, error } = await createClient(sito.supabase.url, CHIAVE_PUBBLICA).from('immobili').select('indirizzo, lat, lng')
    expect(data).toBeNull()
    expect(error).not.toBeNull()
  })

  it('passando da «Mappa» a «Niente» dal modulo admin, i dati spariscono dal sito', async () => {
    const id = await creaAnnuncio()
    expect((await salva(id, { mostra_posizione: 'nascosta' })).status).toBe(200)
    const tutto = await tuttoPerIlVisitatore(id)
    expect(presenti(tutto, SEGRETI)).toEqual([])
    expect((await leggi(id)).indirizzo).toBe(VIA)
  })
})

describe('modifica di un annuncio', () => {
  it('senza accesso admin non si modifica nulla', async () => {
    const id = await creaAnnuncio()
    const r = await fetch(`${sito.url}/api/admin/immobili/${id}`, { method: 'PATCH', body: modulo({ titolo: 'Intruso' }) })
    expect(r.status).toBe(401)
    expect((await leggi(id)).titolo).toBe('Cascina di prova')
  })

  it('salva i campi modificati', async () => {
    const id = await creaAnnuncio()
    const r = await salva(id, { titolo: 'Titolo nuovo', prezzo: '95000', caratteristiche: JSON.stringify({ bagni: 2 }) })
    expect(r.status).toBe(200)
    expect(await leggi(id)).toMatchObject({ titolo: 'Titolo nuovo', prezzo: '95000', caratteristiche: { bagni: 2 }, lat: LAT, lng: LNG })
  })

  it('svuotare prezzo, m² e locali li toglie davvero', async () => {
    const id = await creaAnnuncio()
    expect((await salva(id, { prezzo: '', mq: '', locali: '' })).status).toBe(200)
    expect(await leggi(id)).toMatchObject({ prezzo: null, mq: null, locali: null })
  })

  it('con posizione approssimativa il punto non si sposta a ogni salvataggio', async () => {
    const id = await creaAnnuncio({ posizione_approssimativa: true })
    for (let i = 0; i < 3; i++) {
      const ora = await leggi(id)
      await salva(id, { posizione_approssimativa: 'true', lat: String(ora.lat), lng: String(ora.lng) })
    }
    expect(await leggi(id)).toMatchObject({ lat: LAT, lng: LNG })
  })

  it('un punto trascinato a mano con posizione approssimativa viene spostato una volta sola', async () => {
    const id = await creaAnnuncio({ posizione_approssimativa: true })
    const { posizione } = await (await salva(id, { posizione_approssimativa: 'true', lat: '45.2', lng: '8.5' })).json()
    const dopo = await leggi(id)
    expect(Math.hypot(dopo.lat - 45.2, dopo.lng - 8.5)).toBeGreaterThan(0.001)
    expect(posizione).toEqual({ lat: dopo.lat, lng: dopo.lng })
    await salva(id, { posizione_approssimativa: 'true', lat: String(posizione.lat), lng: String(posizione.lng) })
    expect(await leggi(id)).toMatchObject(posizione)
  })

  it('passando da approssimativa a esatta il punto si ricalcola dall’indirizzo', async () => {
    const id = await creaAnnuncio({ posizione_approssimativa: true })
    await salva(id, { posizione_approssimativa: 'false' })
    expect(await leggi(id)).toMatchObject({ lat: 45.123456, lng: 8.654321 })
  })

  it('se il punto non arriva e l’indirizzo è lo stesso, resta quello salvato', async () => {
    const id = await creaAnnuncio()
    await salva(id, { lat: '', lng: '' })
    expect(await leggi(id)).toMatchObject({ lat: LAT, lng: LNG })
  })

  it('se cambia l’indirizzo ma arriva ancora il punto vecchio, il punto si ricalcola', async () => {
    const id = await creaAnnuncio()
    await salva(id, { indirizzo: 'Via Nuova 1' })
    expect(await leggi(id)).toMatchObject({ indirizzo: 'Via Nuova 1', lat: 45.123456, lng: 8.654321 })
  })
})

describe('galleria foto', () => {
  const caricaFoto = async (id: string, foto: { nome: string; tipo: string; dati: Buffer }[]) => {
    const fd = new FormData()
    for (const f of foto) fd.append('photos', new File([new Uint8Array(f.dati)], f.nome, { type: f.tipo }))
    const r = await admin(`/api/admin/immobili/${id}/photos/upload`, { method: 'POST', body: fd })
    return { status: r.status, ...(await r.json()) }
  }
  const jpegConGps = () =>
    sharp({ create: { width: 40, height: 30, channels: 3, background: '#a52' } })
      .withExif({ IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '45/1 2/1 13/1' } })
      .jpeg()
      .toBuffer()

  it('aggiunge una foto, senza la posizione GPS dello scatto', async () => {
    const id = await creaAnnuncio()
    const originale = await jpegConGps()
    expect((await sharp(originale).metadata()).exif).toBeDefined()
    const r = await caricaFoto(id, [{ nome: 'a.jpg', tipo: 'image/jpeg', dati: originale }])
    expect(r).toMatchObject({ status: 200, uploaded: 1 })
    expect(await galleria(id)).toEqual([r.photos[0].filename])
    expect((await sharp(sito.supabase.file.get(r.photos[0].filename)!).metadata()).exif).toBeUndefined()
  })

  it('una foto illeggibile non blocca le altre', async () => {
    const id = await creaAnnuncio()
    const r = await caricaFoto(id, [
      { nome: 'rotta.jpg', tipo: 'image/jpeg', dati: Buffer.from('non sono una foto') },
      { nome: 'buona.jpg', tipo: 'image/jpeg', dati: await jpegConGps() },
    ])
    expect(r).toMatchObject({ status: 200, uploaded: 1 })
    expect(r.errors).toHaveLength(1)
  })

  it('riordina, cambia copertina ed elimina, anche dall’archivio', async () => {
    const id = await creaAnnuncio()
    await mettiFoto(id, 'a.jpg', ['b.jpg', 'c.jpg', 'd.jpg'])
    expect((await riordina(id, ['c.jpg', 'a.jpg', 'b.jpg'])).status).toBe(200)
    expect((await leggi(id)).immaginecopertina).toBe('c.jpg')
    expect(await galleria(id)).toEqual(['c.jpg', 'a.jpg', 'b.jpg'])
    expect([...sito.supabase.file.keys()].sort()).toEqual(['a.jpg', 'b.jpg', 'c.jpg'])
  })

  it('sulla scheda pubblica la copertina scelta è la prima foto', async () => {
    const id = await creaAnnuncio()
    await mettiFoto(id, 'c.jpg', ['a.jpg', 'b.jpg', 'c.jpg'])
    const html = await (await fetch(`${sito.url}/immobili/cascina-di-prova`)).text()
    const galleriaHtml = html.slice(html.indexOf('gallery-root'))
    expect(galleriaHtml.match(/immobili(?:%2F|\/)([abc]\.jpg)/)?.[1]).toBe('c.jpg')
  })

  it('rifiuta foto che non sono di questo annuncio e non cancella nulla', async () => {
    const id = await creaAnnuncio()
    await mettiFoto(id, 'a.jpg', ['b.jpg'])
    expect((await riordina(id, ['a.jpg', 'di-un-altro.jpg'])).status).toBe(400)
    expect(await galleria(id)).toEqual(['b.jpg'])
    expect(sito.supabase.file.size).toBe(2)
  })

  it('se il database non risponde, le foto restano in archivio e l’errore si vede', async () => {
    const id = await creaAnnuncio()
    await mettiFoto(id, 'a.jpg', ['b.jpg', 'c.jpg'])
    for (const guasto of ['GET /rest/v1/immobili_foto', 'DELETE /rest/v1/immobili_foto', 'PATCH /rest/v1/immobili']) {
      sito.supabase.guasti.clear()
      sito.supabase.guasti.add(guasto)
      expect((await riordina(id, ['a.jpg', 'b.jpg'])).status, guasto).toBe(500)
      expect(sito.supabase.file.size, guasto).toBe(3)
    }
  })

  it('eliminando dalla galleria la foto di copertina, la copertina passa alla successiva', async () => {
    const id = await creaAnnuncio()
    await mettiFoto(id, 'a.jpg', ['a.jpg', 'b.jpg'])
    const { rows } = await sito.supabase.db.query<{ id: string }>(`select id from public.immobili_foto where filename = 'a.jpg'`)
    expect((await admin(`/api/admin/immobili/${id}/photos/${rows[0].id}`, { method: 'DELETE' })).status).toBe(200)
    expect((await leggi(id)).immaginecopertina).toBe('b.jpg')
  })
})

describe('creazione di un annuncio', () => {
  const crea = async (copertina: Buffer) => {
    const fd = modulo()
    fd.append('foto_copertina', new File([new Uint8Array(copertina)], 'casa.jpg', { type: 'image/jpeg' }))
    const r = await admin('/api/immobili/create', { method: 'POST', body: fd })
    return { status: r.status, ...(await r.json()) }
  }
  const quanti = async () => (await sito.supabase.db.query('select id from public.immobili')).rows.length
  const foto = () => sharp({ create: { width: 40, height: 30, channels: 3, background: '#a52' } }).jpeg().toBuffer()

  it('crea l’annuncio con la copertina', async () => {
    const r = await crea(await foto())
    expect(r.status).toBe(200)
    const salvato = await leggi(r.id)
    expect(salvato).toMatchObject({ titolo: 'Cascina di prova', lat: LAT, lng: LNG })
    expect([...sito.supabase.file.keys()]).toEqual([salvato.immaginecopertina])
  })

  it('con una copertina illeggibile non crea nulla e lo dice', async () => {
    const r = await crea(Buffer.from('non sono una foto'))
    expect(r).toMatchObject({ status: 400, error: 'casa.jpg: foto non leggibile' })
    expect(await quanti()).toBe(0)
  })

  it('se il database rifiuta l’annuncio, la copertina non resta in archivio', async () => {
    sito.supabase.guasti.add('POST /rest/v1/immobili')
    expect((await crea(await foto())).status).toBe(500)
    expect(sito.supabase.file.size).toBe(0)
  })
})

describe('cambio copertina dalla scheda', () => {
  const cambia = async (id: string, dati: Buffer) => {
    const fd = modulo()
    fd.append('foto_copertina', new File([new Uint8Array(dati)], 'nuova.jpg', { type: 'image/jpeg' }))
    return (await admin(`/api/admin/immobili/${id}`, { method: 'PATCH', body: fd })).json()
  }
  const foto = () => sharp({ create: { width: 40, height: 30, channels: 3, background: '#a52' } }).jpeg().toBuffer()

  it('toglie dall’archivio la vecchia copertina, ma non se è anche in galleria', async () => {
    const id = await creaAnnuncio()
    await mettiFoto(id, 'a.jpg', ['b.jpg'])
    await cambia(id, await foto())
    expect(sito.supabase.file.has('a.jpg')).toBe(false)
    await sito.supabase.db.query(`update public.immobili set immaginecopertina = 'b.jpg' where id = $1`, [id])
    await cambia(id, await foto())
    expect(sito.supabase.file.has('b.jpg')).toBe(true)
  })

  it('una copertina illeggibile dà un avviso e lascia quella di prima', async () => {
    const id = await creaAnnuncio()
    await mettiFoto(id, 'a.jpg', [])
    expect(await cambia(id, Buffer.from('no'))).toMatchObject({ warning: 'nuova.jpg: foto non leggibile' })
    expect((await leggi(id)).immaginecopertina).toBe('a.jpg')
    expect(sito.supabase.file.has('a.jpg')).toBe(true)
  })
})

describe('nota privacy vicino ai contatti', () => {
  it('compare nella scheda, in italiano e in inglese, con il link all’informativa', async () => {
    await creaAnnuncio()
    const apri = (lang: string) =>
      fetch(`${sito.url}/immobili/cascina-di-prova`, { headers: { cookie: `lang=${lang}` } }).then(r => r.text())
    const italiano = await apri('it')
    expect(italiano).toContain('usiamo i tuoi dati solo per gestire la tua richiesta')
    expect(italiano).toContain('href="/privacy"')
    expect(await apri('en')).toContain('we use your details only to handle your request')
  })
})
