'use client'

import { useState, useRef, useEffect, useMemo, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import PhotoHeroCarousel from './PhotoHeroCarousel'
import FormLocationMap from './FormLocationMap'
import { buildEditSlots, caricaFoto, preparaFoto, type EditSlot, type PhotoRow } from '@/lib/fotoAnnuncio'
import {
  TIPOLOGIE,
  STATI_CONSERVAZIONE,
  ORIENTAMENTI,
  DOTAZIONI,
  RISCALDAMENTI,
  CLASSI_ENERGETICHE,
  sanitizeCaratteristiche,
  type Caratteristiche,
} from '@/lib/caratteristiche'

type Immobile = {
  id: string
  titolo: string
  titolo_en: string | null
  citta: string | null
  prezzo: number | null
  descrizione: string | null
  descrizione_en: string | null
  featured: boolean
  pubblicato: boolean
  stato: string
  tipo_contratto: string | null
  indirizzo: string | null
  posizione_approssimativa: boolean
  mostra_posizione?: string | null
  caratteristiche?: Caratteristiche | null
  mq: number | null
  locali: number | null
  immaginecopertina: string | null
  slug: string
  lat?: number | null
  lng?: number | null
}

type Props = { item?: Immobile | null; onPersisted?: () => void }

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? ''
function imgUrl(p: string | null) {
  if (!p) return null
  if (p.startsWith('http') || p.startsWith('/')) return p
  return `${SUPABASE_URL}/storage/v1/object/public/immobili/${p}`
}

/** Scelta a pulsante (selezionata = scura): più semplice di radio e checkbox piccoli. */
function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={`rounded-full border-2 px-4 py-2 text-sm font-semibold transition-colors ${
        on ? 'border-neutral-900 bg-neutral-900 text-white' : 'border-neutral-200 bg-white text-neutral-700 hover:border-neutral-400'
      }`}
    >
      {children}
    </button>
  )
}

/** Contatore − [n] + (come i portali). Vuoto = non indicato. */
function Stepper({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const n = value === '' ? 0 : Number(value) || 0
  const btn =
    'h-11 w-11 rounded-xl border border-neutral-300 text-lg font-bold text-neutral-700 hover:border-neutral-900 disabled:opacity-40'
  return (
    <div>
      <span className="block text-xs text-neutral-500 mb-1">{label}</span>
      <div className="flex items-center gap-2">
        <button type="button" className={btn} aria-label={`Meno ${label}`} disabled={value === '' || n <= 0} onClick={() => onChange(n <= 1 ? '' : String(n - 1))}>−</button>
        <span className="w-10 text-center text-base font-bold tabular-nums">{value === '' ? '–' : n}</span>
        <button type="button" className={btn} aria-label={`Più ${label}`} onClick={() => onChange(String(n + 1))}>+</button>
      </div>
    </div>
  )
}

export default function UnifiedImmobileForm({ item, onPersisted }: Props) {
  const router = useRouter()
  const isNew = !item
  const multiFileRef = useRef<HTMLInputElement>(null)
  const editFileRef = useRef<HTMLInputElement>(null)

  const [form, setForm] = useState({
    titolo: item?.titolo ?? '',
    titolo_en: item?.titolo_en ?? '',
    citta: item?.citta ?? '',
    prezzo: item?.prezzo !== null && item?.prezzo !== undefined ? String(item.prezzo) : '',
    descrizione: item?.descrizione ?? '',
    descrizione_en: item?.descrizione_en ?? '',
    featured: item?.featured ?? false,
    pubblicato: item?.pubblicato ?? true,
    stato: item?.stato ?? 'disponibile',
    tipo_contratto: item?.tipo_contratto ?? 'vendita',
    indirizzo: item?.indirizzo ?? '',
    posizione_approssimativa: item?.posizione_approssimativa ?? true,
    mostra_posizione: (item?.mostra_posizione === 'paese' || item?.mostra_posizione === 'nascosta'
      ? item.mostra_posizione
      : 'mappa') as 'mappa' | 'paese' | 'nascosta',
    mq: item?.mq !== null && item?.mq !== undefined ? String(item.mq) : '',
    locali: item?.locali !== null && item?.locali !== undefined ? String(item.locali) : '',
  })

  // Caratteristiche (stile portali): tutto opzionale, salvato come JSON.
  const c0 = item?.caratteristiche ?? {}
  const [caratt, setCaratt] = useState({
    tipologia: c0.tipologia ?? '',
    mq_calpestabili: c0.mq_calpestabili != null ? String(c0.mq_calpestabili) : '',
    mq_terreno: c0.mq_terreno != null ? String(c0.mq_terreno) : '',
    bagni: c0.bagni != null ? String(c0.bagni) : '',
    piani: c0.piani != null ? String(c0.piani) : '',
    stato_conservazione: c0.stato_conservazione ?? '',
    ascensore: c0.ascensore === true ? 'si' : c0.ascensore === false ? 'no' : '',
    orientamento: (c0.orientamento ?? []) as string[],
    dotazioni: (c0.dotazioni ?? []) as string[],
    anno_costruzione: c0.anno_costruzione != null ? String(c0.anno_costruzione) : '',
    riscaldamento: c0.riscaldamento ?? '',
    classe_energetica: c0.classe_energetica ?? '',
  })
  const setC = (k: keyof typeof caratt, v: unknown) => setCaratt(c => ({ ...c, [k]: v }))
  const toggleC = (k: 'orientamento' | 'dotazioni', v: string) =>
    setCaratt(c => ({ ...c, [k]: c[k].includes(v) ? c[k].filter(x => x !== v) : [...c[k], v] }))

  // Nuovo immobile: procedura guidata a passi. In modifica si vede tutto insieme.
  const STEPS = ['Foto', 'Dati', 'Caratteristiche', 'Descrizione', 'Dove', 'Pubblica'] as const
  const [step, setStep] = useState(1)
  const show = (n: number) => !isNew || step === n

  // Edit mode: unica lista (1ª = copertina)
  const [editSlots, setEditSlots] = useState<EditSlot[]>([])

  // New mode: multiple photos upfront
  const [newFotoFiles, setNewFotoFiles] = useState<File[]>([])
  const [newFotoPreviews, setNewFotoPreviews] = useState<string[]>([])
  const [draggingIndex, setDraggingIndex] = useState<number | null>(null)
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null)

  /** Finché la galleria non è arrivata non si può salvare: le foto mancanti verrebbero cancellate. */
  const [galleryState, setGalleryState] = useState<'loading' | 'ready' | 'error'>(isNew ? 'ready' : 'loading')
  const [galleryAttempt, setGalleryAttempt] = useState(0)

  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState('')
  const [warning, setWarning] = useState('')
  /** Annuncio creato, ma alcune foto non sono partite: si resta qui per dirlo. */
  const [missingPhotos, setMissingPhotos] = useState<{ editUrl: string; errors: string[] } | null>(null)
  const [translatingTitolo, setTranslatingTitolo] = useState(false)
  const [translatingDesc, setTranslatingDesc] = useState(false)

  const [mapPreview, setMapPreview] = useState<{ lat: number; lng: number } | null>(
    !isNew && item?.lat != null && item?.lng != null
      ? { lat: item.lat, lng: item.lng }
      : null,
  )

  const [coordsFromDrag, setCoordsFromDrag] = useState(false)
  const dragAnchorRef = useRef<{ indirizzo: string; citta: string } | null>(null)
  const addrFormRef = useRef({ indirizzo: form.indirizzo, citta: form.citta })
  addrFormRef.current = { indirizzo: form.indirizzo, citta: form.citta }

  const savedAddressKey = `${(item?.indirizzo ?? '').trim()}|${(item?.citta ?? '').trim()}`
  const currentAddressKey = `${form.indirizzo.trim()}|${form.citta.trim()}`
  const addressMatchesSaved = !isNew && currentAddressKey === savedAddressKey

  const editCarouselUrls = useMemo(() => {
    if (isNew || !item) return []
    return editSlots
      .map(s => (s.kind === 'pending' ? s.preview : imgUrl(s.filename)))
      .filter((u): u is string => Boolean(u))
  }, [isNew, item, editSlots])

  useEffect(() => {
    if (isNew || !item) return
    if (item.lat != null && item.lng != null) {
      setMapPreview({ lat: item.lat, lng: item.lng })
    }
  }, [isNew, item?.id, item?.lat, item?.lng])

  const handleMarkerMove = useCallback((la: number, ln: number) => {
    const { indirizzo, citta } = addrFormRef.current
    dragAnchorRef.current = { indirizzo, citta }
    setCoordsFromDrag(true)
    setMapPreview({ lat: la, lng: ln })
  }, [])

  useEffect(() => {
    const parts = [form.indirizzo?.trim(), form.citta?.trim()].filter(Boolean)
    const q = parts.join(', ')
    if (q.length < 4) return

    const anchor = dragAnchorRef.current
    if (
      coordsFromDrag &&
      anchor !== null &&
      anchor.indirizzo.trim() === form.indirizzo.trim() &&
      anchor.citta.trim() === form.citta.trim()
    ) {
      return
    }

    if (addressMatchesSaved) return

    const t = window.setTimeout(() => {
      fetch(`/api/geocode?q=${encodeURIComponent(q)}`)
        .then(r => (r.ok ? r.json() : null))
        .then(d => {
          if (d && typeof d.lat === 'number' && typeof d.lng === 'number') {
            dragAnchorRef.current = null
            setCoordsFromDrag(false)
            setMapPreview({ lat: d.lat, lng: d.lng })
          }
        })
        .catch(() => {})
    }, 550)

    return () => window.clearTimeout(t)
  }, [form.indirizzo, form.citta, coordsFromDrag, addressMatchesSaved])

  // Load existing photos in edit mode
  useEffect(() => {
    if (isNew || !item) return
    let cancelled = false
    setGalleryState('loading')
    fetch(`/api/admin/immobili/${item.id}/photos`)
      .then(async r => {
        const d = (await r.json()) as { photos?: PhotoRow[] }
        if (!r.ok || !d.photos) throw new Error('galleria non disponibile')
        if (cancelled) return
        setEditSlots(buildEditSlots(item.immaginecopertina, d.photos))
        setGalleryState('ready')
      })
      .catch(() => {
        if (!cancelled) setGalleryState('error')
      })
    return () => {
      cancelled = true
    }
  }, [isNew, item?.id, item?.immaginecopertina, galleryAttempt])

  const set = (k: string, v: unknown) => setForm(f => ({ ...f, [k]: v }))

  const handleTranslate = async (field: 'titolo' | 'descrizione') => {
    const text = field === 'titolo' ? form.titolo : form.descrizione
    if (!text.trim()) return
    field === 'titolo' ? setTranslatingTitolo(true) : setTranslatingDesc(true)
    try {
      const res = await fetch('/api/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      })
      const data = await res.json()
      if (!res.ok) { alert(`Errore traduzione: ${data.error}`); return }
      set(field === 'titolo' ? 'titolo_en' : 'descrizione_en', data.translated)
    } catch {
      alert('Errore di rete durante la traduzione')
    } finally {
      field === 'titolo' ? setTranslatingTitolo(false) : setTranslatingDesc(false)
    }
  }

  // New mode: add photos
  const handleNewFoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? [])
    setNewFotoFiles(prev => [...prev, ...files])
    setNewFotoPreviews(prev => [...prev, ...files.map(f => URL.createObjectURL(f))])
    e.target.value = ''
  }

  const deleteNewFoto = (idx: number) => {
    setNewFotoFiles(prev => prev.filter((_, i) => i !== idx))
    setNewFotoPreviews(prev => prev.filter((_, i) => i !== idx))
  }

  const moveNewFoto = (from: number, to: number) => {
    if (to < 0 || to >= newFotoFiles.length) return
    setNewFotoFiles(prev => { const a = [...prev]; [a[from], a[to]] = [a[to], a[from]]; return a })
    setNewFotoPreviews(prev => { const a = [...prev]; [a[from], a[to]] = [a[to], a[from]]; return a })
  }

  const moveEditSlot = (from: number, to: number) => {
    setEditSlots(prev => {
      if (to < 0 || to >= prev.length) return prev
      const a = [...prev]
      ;[a[from], a[to]] = [a[to], a[from]]
      return a
    })
  }

  const deleteEditSlot = (idx: number) => {
    setEditSlots(prev => prev.filter((_, i) => i !== idx))
  }

  const handleEditFoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? [])
    const next: EditSlot[] = files.map((file, i) => ({
      kind: 'pending' as const,
      tempId: `p-${Date.now()}-${i}`,
      file,
      preview: URL.createObjectURL(file),
    }))
    setEditSlots(prev => [...prev, ...next])
    e.target.value = ''
  }

  /** Controlla i campi di un passo; restituisce il messaggio d'errore oppure '' se è tutto a posto. */
  function validateStep(n: number): string {
    if (n === 1 && isNew && newFotoFiles.length === 0) return 'Carica almeno una foto per continuare.'
    if (n === 1 && !isNew && editSlots.length === 0) return 'Serve almeno una foto.'
    if (n === 2 && !form.titolo.trim()) return 'Scrivi un titolo per continuare.'
    if (n === 5) {
      if (!form.citta.trim()) return 'Scrivi il paese (o la città) per continuare.'
      if (form.mostra_posizione === 'mappa' && !form.indirizzo.trim()) {
        return "Per mostrare la mappa serve l'indirizzo. Altrimenti scegli «Solo il paese»."
      }
    }
    return ''
  }

  function goNext() {
    const msg = validateStep(step)
    if (msg) { setError(msg); return }
    setError('')
    setStep(s => Math.min(STEPS.length, s + 1))
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function goBack() {
    setError('')
    setStep(s => Math.max(1, s - 1))
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function handleSave() {
    if (galleryState !== 'ready') return
    for (const n of [1, 2, 5]) {
      const msg = validateStep(n)
      if (msg) {
        setError(msg)
        if (isNew) setStep(n)
        return
      }
    }
    setSaving(true); setError(''); setWarning('')

    try {
      const fd = new FormData()
      const fields: [string, string][] = [
        ['titolo', form.titolo], ['titolo_en', form.titolo_en],
        ['citta', form.citta], ['prezzo', form.prezzo],
        ['descrizione', form.descrizione], ['descrizione_en', form.descrizione_en],
        ['featured', String(form.featured)], ['pubblicato', String(form.pubblicato)],
        ['stato', form.stato], ['tipo_contratto', form.tipo_contratto],
        ['indirizzo', form.indirizzo],
        ['posizione_approssimativa', String(form.posizione_approssimativa)],
        ['mostra_posizione', form.mostra_posizione],
        ['mq', form.mq], ['locali', form.locali],
        ['caratteristiche', JSON.stringify(sanitizeCaratteristiche({
          ...caratt,
          ascensore: caratt.ascensore === 'si' ? true : caratt.ascensore === 'no' ? false : undefined,
        }))],
      ]
      fields.forEach(([k, v]) => fd.append(k, v))
      if (mapPreview && Number.isFinite(mapPreview.lat) && Number.isFinite(mapPreview.lng)) {
        fd.append('lat', String(mapPreview.lat))
        fd.append('lng', String(mapPreview.lng))
      }

      if (isNew) {
        // Prima l'annuncio con la copertina, poi le altre foto una alla volta (così il peso totale non conta).
        fd.append('foto_copertina', await preparaFoto(newFotoFiles[0]))
        const res = await fetch('/api/immobili/create', { method: 'POST', body: fd })
        const data = await res.json().catch(() => ({}))
        if (!res.ok || !data.id) throw new Error(data.error ?? 'Creazione non riuscita, riprova')

        const nonCaricate: string[] = []
        for (const file of newFotoFiles.slice(1)) {
          try {
            await caricaFoto(data.id, file)
          } catch (e) {
            nonCaricate.push(e instanceof Error ? e.message : file.name)
          }
        }
        setSaved(true)
        const editUrl = `/admin/immobili/gestione?id=${encodeURIComponent(String(data.id))}`
        if (nonCaricate.length > 0) {
          setMissingPhotos({ editUrl, errors: nonCaricate })
          window.scrollTo({ top: 0, behavior: 'smooth' })
        } else {
          setTimeout(() => router.replace(editUrl), 1000)
        }
      } else {
        // Ogni foto caricata diventa subito «salvata»: se una fallisce, riprovando partono solo le mancanti.
        const order: string[] = []
        for (const slot of editSlots) {
          if (slot.kind === 'saved') {
            order.push(slot.filename)
            continue
          }
          const row = await caricaFoto(item!.id, slot.file)
          order.push(row.filename)
          setEditSlots(prev =>
            prev.map(s =>
              s.kind === 'pending' && s.tempId === slot.tempId
                ? { kind: 'saved', photoId: row.id, filename: row.filename }
                : s,
            ),
          )
          URL.revokeObjectURL(slot.preview)
        }
        const syncRes = await fetch(`/api/admin/immobili/${item!.id}/photos/sync-layout`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ order }),
        })
        const syncData = await syncRes.json().catch(() => ({}))
        if (!syncRes.ok) throw new Error(syncData.error ?? 'Errore sincronizzazione foto')

        const res = await fetch(`/api/admin/immobili/${item!.id}`, { method: 'PATCH', body: fd })
        const data = await res.json()
        if (!res.ok) throw new Error(data.error ?? 'Errore salvataggio')
        if (data.warning) setWarning(data.warning)
        if (data.posizione) setMapPreview(data.posizione)

        setSaved(true)
        onPersisted?.()
        router.refresh()
        setTimeout(() => setSaved(false), 3000)
      }
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Errore')
    } finally {
      setSaving(false)
    }
  }

  const inp = 'w-full border border-neutral-300 rounded-xl px-4 py-3 text-sm focus:border-neutral-900 outline-none bg-white'
  const sel = 'w-full border border-neutral-300 rounded-xl px-4 py-3 text-sm focus:border-neutral-900 outline-none bg-white'
  const lbl = 'block text-xs font-bold uppercase tracking-wider text-neutral-500 mb-1'
  const transBtn = 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-300 text-xs font-semibold text-neutral-600 hover:border-neutral-900 hover:text-neutral-900 transition-colors disabled:opacity-50 disabled:cursor-not-allowed'

  const newCarouselUrls = newFotoPreviews

  return (
    <div className="space-y-6">

      {saved && (
        <div className="rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
          ✓ {!isNew ? 'Salvato con successo!' : missingPhotos ? 'Immobile creato!' : 'Immobile creato! Reindirizzamento…'}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
      )}
      {warning && (
        <div className="rounded-xl border border-yellow-200 bg-yellow-50 px-4 py-3 text-sm text-yellow-700">⚠️ {warning}</div>
      )}

      {missingPhotos && (
        <div className="rounded-xl border border-yellow-200 bg-yellow-50 px-4 py-3 text-sm text-yellow-700">
          ⚠️ Alcune foto non sono state caricate: {missingPhotos.errors.join(' · ')}.{' '}
          <a href={missingPhotos.editUrl} className="font-bold underline">Apri l&apos;annuncio e aggiungile</a>
        </div>
      )}

      {/* ── Avanzamento (solo nuovo immobile) ── */}
      {isNew && (
        <div>
          <ol style={{ display: 'flex', gap: '.4rem', listStyle: 'none', margin: 0, padding: 0 }} aria-label="Avanzamento">
            {STEPS.map((label, i) => {
              const n = i + 1
              const done = n < step
              const current = n === step
              return (
                <li key={label} style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ height: 6, borderRadius: 99, background: done || current ? '#c4622d' : '#e5e0d9', opacity: current ? 1 : done ? 0.55 : 1 }} />
                  <div style={{ marginTop: 6, fontSize: 11, fontWeight: 700, letterSpacing: '.04em', textTransform: 'uppercase', color: current ? '#0c0c0a' : '#9a948b', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {n}. {label}
                  </div>
                </li>
              )
            })}
          </ol>
        </div>
      )}

      {/* ── FOTO (carousel + griglia, stile listing tipo portali) ── */}
      {show(1) && (isNew ? (
        <div>
          <label className={lbl}>📸 Foto — carica tutte insieme (1ª = copertina, scorrimento automatico ogni 5s)</label>
          {newCarouselUrls.length > 0 && <PhotoHeroCarousel urls={newCarouselUrls} intervalMs={5000} />}
          {newFotoFiles.length > 0 && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(100px, 1fr))', gap: '.75rem', marginBottom: '1rem' }}>
              {newFotoFiles.map((_, idx) => (
                <div
                  key={idx}
                  draggable
                  onDragStart={() => setDraggingIndex(idx)}
                  onDragOver={e => { e.preventDefault(); setDragOverIndex(idx) }}
                  onDragLeave={() => setDragOverIndex(null)}
                  onDrop={() => { if (draggingIndex !== null && draggingIndex !== idx) moveNewFoto(draggingIndex, idx); setDragOverIndex(null); setDraggingIndex(null) }}
                  style={{
                    position: 'relative', aspectRatio: '1', borderRadius: '8px', overflow: 'hidden',
                    background: '#ece7e1', cursor: 'move',
                    border: draggingIndex === idx ? '2px solid #c4622d' : dragOverIndex === idx ? '2px dashed #c4622d' : '2px solid transparent',
                    opacity: draggingIndex === idx ? .6 : 1,
                  }}
                >
                  <img src={newFotoPreviews[idx]} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  {idx === 0 && (
                    <div style={{ position: 'absolute', top: 4, left: 4, background: '#c4622d', color: '#fff', padding: '2px 6px', borderRadius: 4, fontSize: 10, fontWeight: 700 }}>COPERTINA</div>
                  )}
                  <button type="button" onClick={() => deleteNewFoto(idx)}
                    style={{ position: 'absolute', top: 4, right: 4, background: 'rgba(0,0,0,.7)', color: '#fff', border: 'none', borderRadius: 4, width: 24, height: 24, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 14 }}>✕</button>
                </div>
              ))}
            </div>
          )}
          <input ref={multiFileRef} type="file" multiple accept="image/jpeg,image/png,image/webp" className="hidden" onChange={handleNewFoto} />
          <button type="button" onClick={() => multiFileRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-xl border border-neutral-300 px-4 py-2.5 text-sm font-semibold hover:border-neutral-900 transition-colors">
            + {newFotoFiles.length === 0 ? 'Aggiungi foto' : 'Aggiungi altre foto'}
          </button>
        </div>
      ) : (
        <div>
          <label className={lbl}>📸 Foto — carica tutte insieme (max consigliato 15). La prima in griglia è la copertina. Trascina per riordinare.</label>
          {galleryState === 'loading' && <p className="text-sm text-neutral-500 mb-3">Caricamento foto…</p>}
          {galleryState === 'error' && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 mb-3 text-sm text-red-700">
              Non riesco a leggere le foto di questo annuncio. Per non rischiare di cancellarle, il salvataggio è sospeso.{' '}
              <button type="button" className="font-bold underline" onClick={() => setGalleryAttempt(n => n + 1)}>Riprova</button>
            </div>
          )}
          {editCarouselUrls.length > 0 && <PhotoHeroCarousel urls={editCarouselUrls} intervalMs={5000} />}
          {editSlots.length > 0 && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(100px, 1fr))', gap: '.75rem', marginBottom: '1rem' }}>
              {editSlots.map((slot, idx) => (
                <div
                  key={slot.kind === 'pending' ? slot.tempId : `${slot.filename}-${idx}`}
                  draggable
                  onDragStart={() => setDraggingIndex(idx)}
                  onDragOver={e => { e.preventDefault(); setDragOverIndex(idx) }}
                  onDragLeave={() => setDragOverIndex(null)}
                  onDrop={() => {
                    if (draggingIndex !== null && draggingIndex !== idx) moveEditSlot(draggingIndex, idx)
                    setDragOverIndex(null)
                    setDraggingIndex(null)
                  }}
                  style={{
                    position: 'relative',
                    aspectRatio: '1',
                    borderRadius: '8px',
                    overflow: 'hidden',
                    background: '#ece7e1',
                    cursor: 'move',
                    border: draggingIndex === idx ? '2px solid #c4622d' : dragOverIndex === idx ? '2px dashed #c4622d' : '2px solid transparent',
                    opacity: draggingIndex === idx ? 0.6 : 1,
                  }}
                >
                  <img
                    src={slot.kind === 'pending' ? slot.preview : imgUrl(slot.filename) ?? ''}
                    alt=""
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  />
                  {idx === 0 && (
                    <div style={{ position: 'absolute', top: 4, left: 4, background: '#c4622d', color: '#fff', padding: '2px 6px', borderRadius: 4, fontSize: 10, fontWeight: 700 }}>
                      COPERTINA
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => deleteEditSlot(idx)}
                    style={{
                      position: 'absolute',
                      top: 4,
                      right: 4,
                      background: 'rgba(0,0,0,.7)',
                      color: '#fff',
                      border: 'none',
                      borderRadius: 4,
                      width: 24,
                      height: 24,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: 14,
                    }}
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>
          )}
          <input ref={editFileRef} type="file" multiple accept="image/jpeg,image/png,image/webp" className="hidden" onChange={handleEditFoto} />
          <button
            type="button"
            onClick={() => editFileRef.current?.click()}
            disabled={galleryState !== 'ready' || saving}
            className="inline-flex items-center gap-2 rounded-xl border border-neutral-300 px-4 py-2.5 text-sm font-semibold hover:border-neutral-900 transition-colors"
          >
            + {editSlots.length === 0 ? 'Aggiungi foto' : 'Aggiungi altre foto'}
          </button>
        </div>
      ))}

      {/* ── DATI PRINCIPALI ── */}
      <div className={`grid grid-cols-2 gap-4${show(2) ? '' : ' hidden'}`}>
        <div className="col-span-2">
          <label className={lbl}>Titolo (IT) *</label>
          <input className={inp} value={form.titolo} onChange={e => set('titolo', e.target.value)} placeholder="Es. Cascinale ristrutturato con vista sulle colline" />
        </div>
        <div>
          <label className={lbl}>Tipo contratto</label>
          <select className={sel} value={form.tipo_contratto} onChange={e => set('tipo_contratto', e.target.value)}>
            <option value="vendita">Vendita</option>
            <option value="affitto">Affitto</option>
          </select>
        </div>
        <div>
          <label className={lbl}>Prezzo (€)</label>
          <input className={inp} type="number" value={form.prezzo} onChange={e => set('prezzo', e.target.value)} placeholder="Lascia vuoto = Su richiesta" />
        </div>
        <div>
          <label className={lbl}>Stato</label>
          <select className={sel} value={form.stato} onChange={e => set('stato', e.target.value)}>
            <option value="disponibile">🟢 Disponibile</option>
            <option value="venduto">🔴 Venduto</option>
          </select>
        </div>
      </div>

      {/* ── CARATTERISTICHE (stile portali, tutto facoltativo) ── */}
      <div className={`space-y-7${show(3) ? '' : ' hidden'}`}>
        <p className="text-xs text-neutral-500">Tutti i campi sono facoltativi: compila quello che sai, più dettagli = scheda più convincente.</p>

        <div>
          <label className={lbl}>Tipo di immobile</label>
          <div className="flex flex-wrap gap-2">
            {TIPOLOGIE.map(o => (
              <Chip key={o.v} on={caratt.tipologia === o.v} onClick={() => setC('tipologia', caratt.tipologia === o.v ? '' : o.v)}>{o.it}</Chip>
            ))}
          </div>
        </div>

        <div>
          <label className={lbl}>Dimensioni</label>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <span className="block text-xs text-neutral-500 mb-1">m² commerciali</span>
              <input className={inp} type="number" min={0} value={form.mq} onChange={e => set('mq', e.target.value)} placeholder="Es. 180" />
            </div>
            <div>
              <span className="block text-xs text-neutral-500 mb-1">m² calpestabili</span>
              <input className={inp} type="number" min={0} value={caratt.mq_calpestabili} onChange={e => setC('mq_calpestabili', e.target.value)} />
            </div>
            <div>
              <span className="block text-xs text-neutral-500 mb-1">m² terreno</span>
              <input className={inp} type="number" min={0} value={caratt.mq_terreno} onChange={e => setC('mq_terreno', e.target.value)} />
            </div>
          </div>
          <div className="flex flex-wrap gap-6 mt-4">
            <Stepper label="Locali" value={form.locali} onChange={v => set('locali', v)} />
            <Stepper label="Bagni" value={caratt.bagni} onChange={v => setC('bagni', v)} />
            <Stepper label="Piani" value={caratt.piani} onChange={v => setC('piani', v)} />
          </div>
        </div>

        <div>
          <label className={lbl}>Stato di conservazione</label>
          <div className="flex flex-wrap gap-2">
            {STATI_CONSERVAZIONE.map(o => (
              <Chip key={o.v} on={caratt.stato_conservazione === o.v} onClick={() => setC('stato_conservazione', caratt.stato_conservazione === o.v ? '' : o.v)}>{o.it}</Chip>
            ))}
          </div>
        </div>

        <div>
          <label className={lbl}>Ascensore</label>
          <div className="flex gap-2">
            <Chip on={caratt.ascensore === 'si'} onClick={() => setC('ascensore', caratt.ascensore === 'si' ? '' : 'si')}>Sì</Chip>
            <Chip on={caratt.ascensore === 'no'} onClick={() => setC('ascensore', caratt.ascensore === 'no' ? '' : 'no')}>No</Chip>
          </div>
        </div>

        <div>
          <label className={lbl}>Orientamento</label>
          <div className="flex flex-wrap gap-2">
            {ORIENTAMENTI.map(o => (
              <Chip key={o.v} on={caratt.orientamento.includes(o.v)} onClick={() => toggleC('orientamento', o.v)}>{o.it}</Chip>
            ))}
          </div>
        </div>

        <div>
          <label className={lbl}>Altre caratteristiche</label>
          <div className="flex flex-wrap gap-2">
            {DOTAZIONI.map(o => (
              <Chip key={o.v} on={caratt.dotazioni.includes(o.v)} onClick={() => toggleC('dotazioni', o.v)}>{o.it}</Chip>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className={lbl}>Anno di costruzione</label>
            <input className={inp} type="number" min={1000} max={2100} value={caratt.anno_costruzione} onChange={e => setC('anno_costruzione', e.target.value)} placeholder="Es. 1985" />
          </div>
          <div>
            <label className={lbl}>Riscaldamento</label>
            <select className={sel} value={caratt.riscaldamento} onChange={e => setC('riscaldamento', e.target.value)}>
              <option value="">Seleziona…</option>
              {RISCALDAMENTI.map(o => <option key={o.v} value={o.v}>{o.it}</option>)}
            </select>
          </div>
          <div>
            <label className={lbl}>Classe energetica</label>
            <select className={sel} value={caratt.classe_energetica} onChange={e => setC('classe_energetica', e.target.value)}>
              <option value="">Seleziona…</option>
              {CLASSI_ENERGETICHE.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
        </div>
      </div>

      {/* ── DESCRIZIONE ── */}
      <div className={show(4) ? '' : 'hidden'}>
        <label className={lbl}>Descrizione (IT)</label>
        <p className="text-xs text-neutral-500 mb-2">Racconta l&apos;immobile con parole semplici: com&apos;è fatto, cosa c&apos;è intorno, perché è speciale.</p>
        <textarea className={inp} rows={8} value={form.descrizione} onChange={e => set('descrizione', e.target.value)} placeholder="Es. Cascinale di 180 m² su due piani, con portico, giardino e vista sulle colline…" />
      </div>

      {/* ── VERSIONE EN ── */}
      <div className={`rounded-xl border border-neutral-200 bg-neutral-50 p-4 space-y-4${show(4) ? '' : ' hidden'}`}>
        <p className="text-xs font-bold uppercase tracking-wider text-neutral-500">
          🌐 Versione inglese <span className="font-normal normal-case tracking-normal text-neutral-400 ml-1">— mostrata ai visitatori EN</span>
        </p>
        <div>
          <div className="flex items-center justify-between mb-1">
            <label className={lbl} style={{ margin: 0 }}>Titolo (EN)</label>
            <button type="button" className={transBtn} onClick={() => handleTranslate('titolo')} disabled={translatingTitolo || !form.titolo.trim()}>
              {translatingTitolo ? '⏳ Traduzione…' : '✨ Traduci automaticamente'}
            </button>
          </div>
          <input className={inp} value={form.titolo_en} onChange={e => set('titolo_en', e.target.value)} placeholder="English title" />
        </div>
        <div>
          <div className="flex items-center justify-between mb-1">
            <label className={lbl} style={{ margin: 0 }}>Descrizione (EN)</label>
            <button type="button" className={transBtn} onClick={() => handleTranslate('descrizione')} disabled={translatingDesc || !form.descrizione.trim()}>
              {translatingDesc ? '⏳ Traduzione…' : '✨ Traduci automaticamente'}
            </button>
          </div>
          <textarea className={inp} rows={6} value={form.descrizione_en} onChange={e => set('descrizione_en', e.target.value)} placeholder="English description" />
        </div>
      </div>

      {/* ── PUBBLICAZIONE ── */}
      <div className={`space-y-4${show(6) ? '' : ' hidden'}`}>
        <div>
          <label className={lbl}>Chi può vedere questo immobile?</label>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {([
              { v: true, t: '🌐 Pubblicalo subito', d: 'Compare sul sito e può essere trovato dai visitatori.' },
              { v: false, t: '📝 Tienilo in bozza', d: 'Resta nascosto: lo vedi solo tu nell’area admin. Potrai pubblicarlo dopo.' },
            ] as const).map(o => (
              <button
                key={String(o.v)}
                type="button"
                onClick={() => set('pubblicato', o.v)}
                className={`text-left rounded-xl border-2 px-4 py-3 transition-colors ${form.pubblicato === o.v ? 'border-neutral-900 bg-neutral-50' : 'border-neutral-200 hover:border-neutral-400'}`}
                aria-pressed={form.pubblicato === o.v}
              >
                <span className="block text-sm font-bold">{o.t}</span>
                <span className="block text-xs text-neutral-500 mt-1">{o.d}</span>
              </button>
            ))}
          </div>
        </div>
        <label className="flex items-center gap-2 cursor-pointer text-sm font-semibold">
          <input type="checkbox" checked={form.featured} onChange={e => set('featured', e.target.checked)} />
          ★ Mettilo «in evidenza» nella home
        </label>
        {isNew && (
          <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-4 text-sm space-y-1">
            <p className="text-xs font-bold uppercase tracking-wider text-neutral-500 mb-2">Riepilogo</p>
            <p><strong>{form.titolo || '—'}</strong></p>
            <p className="text-neutral-600">
              {TIPOLOGIE.find(t => t.v === caratt.tipologia)?.it ? `${TIPOLOGIE.find(t => t.v === caratt.tipologia)!.it} · ` : ''}
              {form.tipo_contratto === 'affitto' ? 'Affitto' : 'Vendita'}
              {form.prezzo ? ` · € ${Number(form.prezzo).toLocaleString('it-IT')}` : ' · Prezzo su richiesta'}
              {form.mq ? ` · ${form.mq} m²` : ''}{form.locali ? ` · ${form.locali} locali` : ''}
            </p>
            <p className="text-neutral-600">
              📍 {form.citta || '—'} ·{' '}
              {form.mostra_posizione === 'mappa' ? 'con mappa' : form.mostra_posizione === 'paese' ? 'solo il paese' : 'posizione nascosta'}
              {' '}· 📸 {newFotoFiles.length} foto
            </p>
          </div>
        )}
      </div>

      {/* ── LOCALIZZAZIONE ── */}
      <div className={show(5) ? '' : 'hidden'}>
        <label className={lbl}>Come vuoi mostrare la posizione sul sito?</label>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-5">
          {([
            { v: 'mappa', t: '🗺 Mappa', d: 'Il visitatore vede la posizione su Google Maps.' },
            { v: 'paese', t: '📍 Solo il paese', d: 'Un banner con il nome del paese, senza mappa (come i portali).' },
            { v: 'nascosta', t: '🙈 Niente', d: 'Non si mostra né mappa né paese.' },
          ] as const).map(o => (
            <button
              key={o.v}
              type="button"
              onClick={() => set('mostra_posizione', o.v)}
              className={`text-left rounded-xl border-2 px-4 py-3 transition-colors ${form.mostra_posizione === o.v ? 'border-neutral-900 bg-neutral-50' : 'border-neutral-200 hover:border-neutral-400'}`}
              aria-pressed={form.mostra_posizione === o.v}
            >
              <span className="block text-sm font-bold">{o.t}</span>
              <span className="block text-xs text-neutral-500 mt-1">{o.d}</span>
            </button>
          ))}
        </div>

        <label className={lbl}>Paese o città *</label>
        <input className={`${inp} mb-4`} value={form.citta} onChange={e => set('citta', e.target.value)} placeholder="Es. Vignale Monferrato" />

        {form.mostra_posizione === 'mappa' && (
          <>
            <label className={lbl}>Indirizzo *</label>
            <p className="text-xs text-neutral-500 mb-2">
              Mentre scrivi, la mappa si aggiorna da sola. Puoi anche trascinare il segnaposto.
            </p>
            <input className={inp} value={form.indirizzo} onChange={e => set('indirizzo', e.target.value)} placeholder="Es. Via Roma 12" />
            {mapPreview && (
              <FormLocationMap
                lat={mapPreview.lat}
                lng={mapPreview.lng}
                approximate={form.posizione_approssimativa}
                editable
                onPositionChange={handleMarkerMove}
              />
            )}
            <label className="flex items-center gap-2 cursor-pointer text-sm font-medium text-neutral-600 mt-3">
              <input type="checkbox" checked={form.posizione_approssimativa} onChange={e => set('posizione_approssimativa', e.target.checked)} />
              Mostra solo un&apos;area indicativa, non il punto preciso (consigliato per la privacy)
            </label>
          </>
        )}
      </div>

      {/* ── AZIONI ── */}
      <div className="flex items-center gap-3 pt-2 border-t border-neutral-200 flex-wrap">
        {isNew && step > 1 && (
          <button type="button" onClick={goBack} disabled={saving || saved}
            className="inline-flex items-center rounded-xl border border-neutral-300 px-5 py-3 text-sm font-semibold text-neutral-700 hover:border-neutral-900 transition-colors disabled:opacity-60">
            ← Indietro
          </button>
        )}
        {isNew && step < STEPS.length ? (
          <button type="button" onClick={goNext}
            className="inline-flex items-center justify-center rounded-xl bg-neutral-900 px-6 py-3 text-sm font-semibold text-white hover:bg-neutral-700 transition-colors">
            Avanti →
          </button>
        ) : (
          <button type="button" onClick={handleSave} disabled={saving || saved || galleryState !== 'ready'}
            className="inline-flex items-center justify-center rounded-xl bg-neutral-900 px-6 py-3 text-sm font-semibold text-white hover:bg-neutral-700 disabled:opacity-60 disabled:cursor-not-allowed transition-colors">
            {saving ? 'Salvataggio…' : saved ? '✓ Salvato' : isNew ? (form.pubblicato ? 'Crea e pubblica' : 'Salva in bozza') : 'Salva modifiche'}
          </button>
        )}
        <button type="button" onClick={() => router.back()}
          className="inline-flex items-center rounded-xl border border-neutral-300 px-5 py-3 text-sm font-semibold text-neutral-700 hover:border-neutral-900 transition-colors">
          Annulla
        </button>
        {!isNew && item?.slug && (
          <a href={`/immobili/${item.slug}`} target="_blank" rel="noopener noreferrer"
            className="inline-flex items-center rounded-xl border border-neutral-300 px-5 py-3 text-sm font-semibold text-neutral-700 hover:border-neutral-900 transition-colors ml-auto">
            ↗ Vedi pagina pubblica
          </a>
        )}
      </div>
    </div>
  )
}
