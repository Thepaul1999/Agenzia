'use client'

import { useCompany } from '@/lib/useCompany'

/** «Chi siamo»: compare solo quando in /admin/agenzia c'è una presentazione. */
export default function AboutSection({ lang }: { lang: string }) {
  const agency = useCompany()
  const en = lang === 'en'
  const text = (en && agency.bioEn) || agency.bio
  if (!text) return null

  return (
    <section id="chi-siamo" data-header-theme="light" style={{ padding: '3.5rem 0', background: '#fff' }}>
      <div className="site-width" style={{ display: 'flex', flexWrap: 'wrap', gap: '2rem', alignItems: 'center', justifyContent: 'center' }}>
        {agency.photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={agency.photo} alt={agency.ownerName} style={{ width: 220, height: 220, objectFit: 'cover', borderRadius: 24 }} />
        ) : null}
        <div style={{ flex: '1 1 280px', maxWidth: '34rem' }}>
          <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 'clamp(1.6rem, 4vw, 2.3rem)', margin: '0 0 .4rem', color: '#0c0c0a' }}>
            {en ? 'About us' : 'Chi siamo'}
          </h2>
          {agency.ownerName ? <p style={{ margin: '0 0 .8rem', fontWeight: 800, color: '#c4622d' }}>{agency.ownerName}</p> : null}
          <p style={{ margin: 0, lineHeight: 1.7, color: '#55504a', whiteSpace: 'pre-line' }}>{text}</p>
        </div>
      </div>
    </section>
  )
}
