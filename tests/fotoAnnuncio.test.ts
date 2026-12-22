import { afterEach, describe, expect, it, vi } from 'vitest'
import { buildEditSlots, caricaFoto, MAX_UPLOAD_BYTES } from '@/lib/fotoAnnuncio'

const nomi = (s: ReturnType<typeof buildEditSlots>) => s.map(x => (x.kind === 'saved' ? x.filename : x.tempId))
const riga = (filename: string, ordine: number) => ({ id: `id-${filename}`, filename, ordine })

describe('elenco foto nel modulo di modifica', () => {
  it('mette per prima la copertina, senza ripeterla', () => {
    expect(nomi(buildEditSlots('c', [riga('b', 1), riga('a', 0), riga('c', 2)]))).toEqual(['c', 'a', 'b'])
    expect(nomi(buildEditSlots('x', [riga('b', 1), riga('a', 0)]))).toEqual(['x', 'a', 'b'])
  })
  it('funziona anche senza copertina', () => {
    expect(nomi(buildEditSlots(null, [riga('b', 1), riga('a', 0)]))).toEqual(['a', 'b'])
  })
})

describe('caricamento di una foto', () => {
  afterEach(() => vi.unstubAllGlobals())
  const foto = new File(['x'], 'casa.jpg', { type: 'image/jpeg' })

  it('riporta l’errore del server invece di darla per caricata', async () => {
    vi.stubGlobal('fetch', async () => Response.json({ success: true, photos: [], errors: ['casa.jpg: foto non leggibile'] }))
    await expect(caricaFoto('1', foto)).rejects.toThrow('casa.jpg: foto non leggibile')
  })
  it('una risposta non JSON (come il rifiuto di Vercel) dà un messaggio comprensibile', async () => {
    vi.stubGlobal('fetch', async () => new Response('Request Entity Too Large', { status: 413 }))
    await expect(caricaFoto('1', foto)).rejects.toThrow('casa.jpg: caricamento non riuscito')
  })
  it('una foto troppo pesante che il browser non sa aprire viene fermata prima dell’invio', async () => {
    const invio = vi.fn()
    vi.stubGlobal('fetch', invio)
    const enorme = new File([new Uint8Array(MAX_UPLOAD_BYTES + 1)], 'grande.jpg', { type: 'image/jpeg' })
    await expect(caricaFoto('1', enorme)).rejects.toThrow('grande.jpg: foto troppo pesante')
    expect(invio).not.toHaveBeenCalled()
  })
})
