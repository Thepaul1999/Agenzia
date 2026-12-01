'use client'

import { useEffect, useState } from 'react'
import { AGENCY_FIELDS, fetchAgency, type AgencyField } from '@/lib/useCompany'

const LABELS: Record<Exclude<AgencyField, 'photo'>, [string, string]> = {
  legalName: ['Ragione sociale', 'Es. Averara Carla'],
  vatNumber: ['Partita IVA', '11 cifre'],
  reaNumber: ['Numero REA', 'Es. AL-123456'],
  address: ['Indirizzo della sede', 'Via, numero, CAP, comune'],
  ownerName: ['Nome del titolare', 'Es. Carla Averara'],
  bio: ['Presentazione (italiano)', 'Due o tre righe: esperienza, zona, come lavorate'],
  bioEn: ['Presentazione (inglese, facoltativa)', ''],
  googleUrl: ['Link al profilo Google dell’agenzia', 'https://…'],
}

export default function AgenziaPage() {
  const [values, setValues] = useState<Record<string, string> | null>(null)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    fetchAgency()
      .then(a => setValues(Object.fromEntries(AGENCY_FIELDS.map(k => [k, a[k] ?? '']))))
      .catch(() => setMessage('Non riesco a leggere i dati: ricarica la pagina.'))
  }, [])

  const set = (key: string, value: string) => setValues(v => ({ ...v, [key]: value }))

  async function upload(file: File) {
    setBusy(true)
    setMessage('Carico la foto…')
    const form = new FormData()
    form.append('photo', file)
    const res = await fetch('/api/admin/agenzia/photo', { method: 'POST', body: form })
    const data = await res.json().catch(() => ({}))
    if (res.ok) set('photo', data.url)
    setMessage(res.ok ? 'Foto caricata: premi Salva.' : (data.error ?? 'Errore'))
    setBusy(false)
  }

  async function save() {
    if (!values) return
    setBusy(true)
    const it = Object.fromEntries(AGENCY_FIELDS.map(k => [`agency.${k}`, values[k].trim()]))
    const res = await fetch('/api/admin/translations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ changes: { it } }),
    })
    setMessage(res.ok ? '✓ Salvato: è già visibile sul sito.' : 'Salvataggio non riuscito.')
    setBusy(false)
  }

  const input = { width: '100%', padding: '.75rem .9rem', border: '1.5px solid #e9e4dd', borderRadius: 10, font: 'inherit', background: '#fff', color: '#0c0c0a' }
  const button = { minHeight: 44, padding: '0 1.5rem', border: 0, borderRadius: 999, background: '#c4622d', color: '#fff', fontWeight: 800, cursor: 'pointer' }

  return (
    <main style={{ maxWidth: 720, margin: '0 auto', padding: '5rem 1rem 3rem', color: '#0c0c0a' }}>
      <h1 style={{ fontSize: '2rem', fontWeight: 800, margin: '0 0 .3rem' }}>Dati agenzia</h1>
      <p style={{ color: '#55504a' }}>Quello che lasci vuoto non compare sul sito.</p>
      {values ? (
        <div style={{ display: 'grid', gap: '1rem' }}>
          {(Object.keys(LABELS) as (keyof typeof LABELS)[]).map(key => (
            <label key={key} style={{ display: 'grid', gap: '.3rem', fontWeight: 700 }}>
              {LABELS[key][0]}
              {key === 'bio' || key === 'bioEn' ? (
                <textarea rows={4} style={input} value={values[key]} placeholder={LABELS[key][1]} onChange={e => set(key, e.target.value)} />
              ) : (
                <input style={input} value={values[key]} placeholder={LABELS[key][1]} onChange={e => set(key, e.target.value)} />
              )}
            </label>
          ))}
          <label style={{ display: 'grid', gap: '.4rem', fontWeight: 700 }}>
            Foto del titolare
            <input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={e => e.target.files?.[0] && upload(e.target.files[0])} />
          </label>
          {values.photo ? (
            <div>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={values.photo} alt="" style={{ width: 140, height: 140, objectFit: 'cover', borderRadius: 16 }} />
              <br />
              <button type="button" onClick={() => set('photo', '')} style={{ background: 'none', border: 0, color: '#b91c1c', cursor: 'pointer', padding: '.5rem 0' }}>
                Togli la foto
              </button>
            </div>
          ) : null}
          <button type="button" onClick={save} disabled={busy} style={button}>Salva</button>
        </div>
      ) : null}
      <p role="status">{message}</p>
    </main>
  )
}
