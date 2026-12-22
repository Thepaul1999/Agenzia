'use client'

import { useState, type ReactNode } from 'react'
import Link from 'next/link'

/** La mappa di Google si carica solo dopo il clic: prima non parte nessuna richiesta a Google. */
export default function MapConsent({ lang, children }: { lang: 'it' | 'en'; children: ReactNode }) {
  const [shown, setShown] = useState(false)
  if (shown) return <>{children}</>
  const en = lang === 'en'
  return (
    <div style={{ padding: '1.5rem', textAlign: 'center', border: '1.5px solid #e9e4dd', borderRadius: 16, background: '#f5f3f0' }}>
      <button
        type="button"
        className="tap"
        onClick={() => setShown(true)}
        style={{ minHeight: 44, padding: '0 1.4rem', border: 0, borderRadius: 999, background: '#c4622d', color: '#fff', fontWeight: 800, cursor: 'pointer' }}
      >
        {en ? 'Show the map' : 'Mostra la mappa'}
      </button>
      <p style={{ margin: '.7rem 0 0', fontSize: '.8rem', lineHeight: 1.5, color: '#55504a' }}>
        {en ? 'The map is provided by Google, which may set its own cookies. ' : 'La mappa è di Google, che può usare i propri cookie. '}
        <Link href="/cookie" style={{ color: '#c4622d', fontWeight: 700 }}>Cookie Policy</Link>
      </p>
    </div>
  )
}
