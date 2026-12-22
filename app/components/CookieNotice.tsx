'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useLang } from '@/lib/useLang'

const KEY = 'cookie_notice_v1'

/** Avviso informativo: il sito usa solo cookie tecnici, le mappe esterne si caricano a richiesta. */
export default function CookieNotice() {
  const lang = useLang()
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    try {
      setVisible(!localStorage.getItem(KEY))
    } catch {}
  }, [])

  // Mentre l'avviso e aperto il selettore lingua si nasconde, per non coprire il tasto.
  useEffect(() => {
    document.documentElement.classList.toggle('cb-open', visible)
    return () => document.documentElement.classList.remove('cb-open')
  }, [visible])

  if (!visible) return null
  const en = lang === 'en'

  const close = () => {
    try {
      localStorage.setItem(KEY, 'ok')
    } catch {}
    setVisible(false)
  }

  return (
    <div className="cookie-notice" role="region" aria-label={en ? 'Cookie notice' : 'Avviso cookie'}>
      <p>
        {en ? 'We only use technical cookies. ' : 'Usiamo solo cookie tecnici. '}
        <Link href="/privacy">Privacy</Link> · <Link href="/cookie">Cookie</Link>
      </p>
      <button type="button" className="tap" onClick={close}>
        {en ? 'OK' : 'Ho capito'}
      </button>
      <style>{`
        .cookie-notice { position: fixed; left: 1rem; bottom: 1rem; z-index: 8500; max-width: 360px; display: flex; align-items: center; gap: .8rem; background: #fff; color: #0c0c0a; border: 1px solid #e9e4dd; border-radius: 14px; padding: .7rem .8rem .7rem 1rem; box-shadow: 0 12px 36px rgba(12,12,10,.16); font-size: .82rem; line-height: 1.5; }
        .cookie-notice p { margin: 0; }
        .cookie-notice a { color: #c4622d; font-weight: 700; }
        .cookie-notice button { flex-shrink: 0; min-height: 40px; padding: 0 1rem; border: 0; border-radius: 999px; background: #c4622d; color: #fff; font-weight: 800; cursor: pointer; }
        @media (max-width: 768px) { .cookie-notice { right: 1rem; max-width: none; bottom: calc(5.2rem + env(safe-area-inset-bottom)); justify-content: space-between; } }
      `}</style>
    </div>
  )
}
