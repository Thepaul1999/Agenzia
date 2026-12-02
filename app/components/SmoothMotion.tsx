'use client'

import { useEffect } from 'react'
import { usePathname } from 'next/navigation'
import Lenis from 'lenis'

/**
 * Movimento discreto per il sito pubblico:
 * - scorrimento morbido con la rotella (non sul telefono, dove lo scorrimento resta quello nativo);
 * - le sezioni e le schede sotto lo schermo compaiono con una leggera salita.
 * Niente di tutto questo parte con «riduci animazioni» attivo, né nell'area admin.
 */
const REVEAL = 'main section, .imm-card, .det-card, .proof-item, .sf-contact-card'

export default function SmoothMotion() {
  const pathname = usePathname()
  const active = !pathname.startsWith('/admin') && !pathname.startsWith('/login')

  useEffect(() => {
    if (!active) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    const lenis = new Lenis({
      duration: 1.05,
      prevent: node => Boolean(node.closest('[role="dialog"], .leaflet-container, textarea, select, [data-lenis-prevent]')),
    })
    let frame = requestAnimationFrame(function raf(time) {
      lenis.raf(time)
      frame = requestAnimationFrame(raf)
    })

    const observer = new IntersectionObserver(
      entries => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add('rv-in')
            observer.unobserve(entry.target)
          }
        }
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.08 },
    )
    const mark = () => {
      document.querySelectorAll<HTMLElement>(REVEAL).forEach(el => {
        if (el.dataset.rv) return
        el.dataset.rv = '1'
        // Solo ciò che è sotto lo schermo: il resto resta subito visibile.
        if (el.getBoundingClientRect().top > window.innerHeight * 0.92) {
          el.classList.add('rv')
          observer.observe(el)
        }
      })
    }
    mark()
    const mutation = new MutationObserver(() => mark())
    mutation.observe(document.body, { childList: true, subtree: true })

    return () => {
      cancelAnimationFrame(frame)
      lenis.destroy()
      observer.disconnect()
      mutation.disconnect()
    }
  }, [active, pathname])

  return null
}
