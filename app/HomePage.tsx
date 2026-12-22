'use client'

import { useEffect, useState, useRef } from 'react'
import { usePathname } from 'next/navigation'
import Link from 'next/link'
import Image from 'next/image'
import './home.css'
import { useLang } from '@/lib/useLang'
import { translations } from '@/lib/language'
import PropertyCard from './components/PropertyCard'
import HeroPropertySlides from './components/HeroPropertySlides'
import BrandLogo from './components/BrandLogo'
import { buildWhatsAppHref } from '@/lib/whatsappUrl'
import AboutSection from './components/AboutSection'
import { useWhatsAppMessage } from '@/lib/useWhatsAppMessage'
import NavDropdown from './components/NavDropdown'
import { EditableText } from './components/EditableText'
import PageRenderer, { type PropertyForBlocks } from './components/cms/PageRenderer'
import type { PageContent } from '@/lib/cms/types'
import { useOptionalAdminDrawer } from '@/app/context/AdminDrawerContext'

type PropertyItem = {
  id?: string | number
  titolo?: string
  slug?: string
  citta?: string | null
  prezzo?: number | string | null
  immaginecopertina?: string | null
  descrizione?: string | null
  featured?: boolean | null
  tipo_contratto?: string | null
  mq?: number | null
  locali?: number | null
  visiteClienteQuestoMese?: number
}

type HomeContentOverrides = {
  heroTitle1?: string
  heroTitle2?: string
  serviceCopy?: string
  territoryCopy?: string
  contactCopy?: string
  navProperties?: string
  navServices?: string
  navTerritory?: string
  navTestimonials?: string
  navContacts?: string
  navReservedArea?: string
  showServices?: boolean
  showTerritory?: boolean
  showTestimonials?: boolean
  showStats?: boolean
}

export default function HomePage({
  properties = [],
  isAdmin = false,
  homeContent = {},
  cmsContent,
  homeHref = '/home',
  immobiliHref = '/immobili',
  propertyBasePath = '/immobili',
}: {
  properties?: PropertyItem[]
  isAdmin?: boolean
  homeContent?: HomeContentOverrides
  cmsContent?: PageContent | null
  /** Link home corrente (pubblico `/home`, mirror admin `/admin/home`) */
  homeHref?: string
  /** Link elenco immobili (pubblico `/immobili`, mirror `/admin/immobili`) */
  immobiliHref?: string
  /** Base path schede in evidenza */
  propertyBasePath?: string
}) {
  const useCms = Boolean(cmsContent && cmsContent.blocks && cmsContent.blocks.length > 0)
  const lang = useLang()
  const pathname = usePathname() ?? ''
  const hideDeskGestioneChip =
    isAdmin && (pathname === '/home' || pathname === '/admin/home')
  const adminDrawer = useOptionalAdminDrawer()
  const t = translations[lang]
  const navProperties = lang === 'it' ? homeContent.navProperties || t.properties : t.properties
  const navServices = lang === 'it' ? homeContent.navServices || t.services : t.services
  const navTerritory = lang === 'it' ? homeContent.navTerritory || t.theTerritory : t.theTerritory
  const navTestimonials = lang === 'it' ? homeContent.navTestimonials || t.testimonials : t.testimonials
  const navContacts = lang === 'it' ? homeContent.navContacts || t.contacts : t.contacts
  const navReservedArea = lang === 'it' ? homeContent.navReservedArea || t.reservedArea : t.reservedArea
  const showServices = lang !== 'it' ? true : homeContent.showServices !== false
  const showTerritory = lang !== 'it' ? true : homeContent.showTerritory !== false
  // Recensioni nascoste finché non ci sono testimonianze reali (rimetti true per riattivarle).
  const SHOW_TESTIMONIALS = false
  const showTestimonials = SHOW_TESTIMONIALS && (lang !== 'it' ? true : homeContent.showTestimonials !== false)
  // Numeri nascosti finché l'agenzia non li conferma: rimettere SHOW_STATS a true.
  const SHOW_STATS = false
  const showStats = SHOW_STATS && (lang !== 'it' ? true : homeContent.showStats !== false)
  const sellHref = buildWhatsAppHref(
    process.env.NEXT_PUBLIC_WHATSAPP_NUMBER ?? '393332397206',
    'Ciao! Vorrei vendere casa e avere una valutazione.' + (lang === 'en' ? ' (Inglese)' : ''),
  )
  const waNumber = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER ?? '393332397206'
  const waHref = buildWhatsAppHref(waNumber, useWhatsAppMessage())

  const [menuOpen, setMenuOpen] = useState(false)
  const [isCompact, setIsCompact] = useState(false)
  const [headerTheme, setHeaderTheme] = useState<'light' | 'dark'>('dark')
  const [activeFilter, setActiveFilter] = useState<'tutti' | 'vendita' | 'affitto'>('tutti')
  const carouselRef = useRef<HTMLDivElement>(null)
  const isHoveringCarousel = useRef(false)

  const scrollCarousel = (dir: 1 | -1) => {
    const el = carouselRef.current
    if (!el) return
    const card = el.querySelector<HTMLElement>('.property-card')
    const cardWidth = (card?.offsetWidth ?? 300) + 24
    el.scrollBy({ left: dir * cardWidth, behavior: 'smooth' })
  }

  
  useEffect(() => {
    const onScroll = () => setIsCompact(window.scrollY > 40)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  
  useEffect(() => {
    const sections = document.querySelectorAll<HTMLElement>('[data-header-theme]')
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting)
        const best = visible.sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0]
        if (!best) return
        const theme = best.target.getAttribute('data-header-theme')
        if (theme === 'light' || theme === 'dark') setHeaderTheme(theme)
      },
      { threshold: 0.45 }
    )
    sections.forEach((s) => observer.observe(s))
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    document.documentElement.setAttribute('data-site-header-theme', headerTheme)
    return () => document.documentElement.removeAttribute('data-site-header-theme')
  }, [headerTheme])

  
  const safeProperties = Array.isArray(properties) ? properties : []

  // Slider nella hero: prima la schermata di benvenuto, poi fino a 5 immobili con foto.
  // Gli immobili stanno nella sezione sotto: la prima foto resta ferma (SHOW_HERO_SLIDER = true per riattivare lo scorrimento).
  const SHOW_HERO_SLIDER = false
  const heroItems = SHOW_HERO_SLIDER ? safeProperties.filter((p) => p.immaginecopertina).slice(0, 5) : []
  const heroTotal = heroItems.length > 0 ? heroItems.length + 1 : 1
  const [heroSlide, setHeroSlide] = useState(0)
  const [heroPaused, setHeroPaused] = useState(false)
  const heroActive = heroSlide % heroTotal
  const heroTouch = useRef<{ x: number; y: number } | null>(null)

  useEffect(() => {
    if (heroTotal < 2 || heroPaused) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const id = window.setInterval(() => setHeroSlide((s) => (s + 1) % heroTotal), 6500)
    return () => window.clearInterval(id)
  }, [heroTotal, heroPaused, heroSlide])

  const onHeroTouchStart = (e: React.TouchEvent) => {
    const t0 = e.touches[0]
    heroTouch.current = { x: t0.clientX, y: t0.clientY }
    setHeroPaused(true)
  }
  const onHeroTouchEnd = (e: React.TouchEvent) => {
    const start = heroTouch.current
    heroTouch.current = null
    const t1 = e.changedTouches[0]
    if (start && heroTotal > 1) {
      const dx = t1.clientX - start.x
      const dy = t1.clientY - start.y
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) {
        setHeroSlide((s) => (((s % heroTotal) + (dx < 0 ? 1 : -1)) + heroTotal) % heroTotal)
      }
    }
    window.setTimeout(() => setHeroPaused(false), 4000)
  }

  const filteredProperties =
    activeFilter === 'tutti'
      ? safeProperties
      : safeProperties.filter((p) => p.tipo_contratto === activeFilter)


  useEffect(() => {
    const el = carouselRef.current
    if (!el || filteredProperties.length <= 3) return
    let rafId: number
    let last = performance.now()
    const speed = 0.04

    const onEnter = () => { isHoveringCarousel.current = true }
    const onLeave = () => { isHoveringCarousel.current = false }
    el.addEventListener('mouseenter', onEnter)
    el.addEventListener('mouseleave', onLeave)

    const step = (now: number) => {
      const delta = now - last
      last = now
      if (!isHoveringCarousel.current && el.scrollWidth > el.clientWidth) {
        el.scrollLeft += delta * speed
        if (el.scrollLeft >= el.scrollWidth - el.clientWidth) el.scrollLeft = 0
      }
      rafId = requestAnimationFrame(step)
    }
    rafId = requestAnimationFrame(step)
    return () => {
      cancelAnimationFrame(rafId)
      el.removeEventListener('mouseenter', onEnter)
      el.removeEventListener('mouseleave', onLeave)
    }
  }, [filteredProperties.length])

  
  const testimonials = [
    { text: "Servizio preciso, disponibile e trasparente. Ci siamo sentiti seguiti dall'inizio alla fine.", role: 'Cliente — Vendita', initial: 'M.R.' },
    { text: 'Abbiamo trovato casa con tempi rapidi e con informazioni sempre chiare su ogni passaggio.', role: 'Cliente — Acquisto', initial: 'L.B.' },
    { text: 'Ottima conoscenza del territorio e approccio professionale, ma sempre molto umano.', role: 'Cliente — Consulenza', initial: 'F.T.' },
  ]

  const stats = [
    { n: '10', suffix: '+', label: t.yearsInTerritory },
    { n: '200', suffix: '+', label: t.propertiesHandled },
    { n: '15', suffix: '', label: t.municipalities },
  ]

  
  const changeLang = (l: 'it' | 'en') => {
    const setter = (window as unknown as Record<string, unknown>).__setLang
    if (typeof setter === 'function') {
      ;(setter as (v: string) => void)(l)
    } else {
      document.cookie = `lang=${l}; path=/; max-age=31536000; SameSite=Lax`
      try { sessionStorage.setItem('lang_session', l) } catch {}
      window.location.reload()
    }
  }

  const scrollTo = (id: string) => {
    const anchor = document.querySelector<HTMLElement>(`[data-scroll-anchor="${id}"]`)
    const el = anchor ?? document.getElementById(id)
    if (!el) return
    const header = document.querySelector('.site-header') as HTMLElement | null
    const headerH = header ? header.getBoundingClientRect().height : 72
    window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - headerH - 12, behavior: 'smooth' })
  }

  return (
    <main className="home-shell">

      {/* ─── HEADER — nome agenzia a sinistra, nav al centro, area riservata a destra ─── */}
      <header
        className={`site-header ${isCompact ? 'is-compact' : ''} ${
          headerTheme === 'dark' ? 'header-dark' : 'header-light'
        }`}
      >
        <div className="site-header-inner site-width">

          {!isAdmin && (
            <Link href="/home" prefetch={false} className="site-brand" aria-label="Agenzia Immobiliare Monferrato — Home">
              <BrandLogo height={44} priority />
            </Link>
          )}

          {/* Nav centrale — solo desktop */}
          <div className="site-nav-area">
            <nav className="site-nav">
              <div className="site-nav-buttons">
                <NavDropdown
                  trigger={navProperties}
                  items={[
                    { label: lang === 'it' ? 'Immobili in evidenza' : 'Featured properties', onClick: () => scrollTo('immobili') },
                    { label: lang === 'it' ? 'Tutti gli immobili' : 'All properties', href: immobiliHref },
                  ]}
                />
                <button className="site-nav-link" onClick={() => scrollTo('servizi')}>{navServices}</button>
                <button className="site-nav-link" onClick={() => scrollTo('territorio')}>{navTerritory}</button>
                {showTestimonials && <button className="site-nav-link" onClick={() => scrollTo('testimonianze')}>{navTestimonials}</button>}
                <NavDropdown
                  trigger={navContacts}
                  items={[
                    { label: 'WhatsApp', onClick: () => window.open(waHref, '_blank') },
                    { label: 'Mail', onClick: () => window.location.href = 'mailto:info@agenziamonferrato.it' },
                    { label: lang === 'it' ? 'Sezione contatti' : 'Contact section', onClick: () => scrollTo('contatti') },
                  ]}
                />
              </div>
            </nav>
          </div>

          {/* Login / Admin — area destra header */}
          <div className="header-right-area">
            {(!hideDeskGestioneChip || !isAdmin) ? (
              <div className="header-right-pill">
                {!isAdmin ? (
                  <Link href="/login" prefetch={false} className="header-login-link">
                    {navReservedArea}
                  </Link>
                ) : (
                  <button
                    type="button"
                    className="header-login-link header-admin-hub-link"
                    title="Apri il menu admin"
                    onClick={() => adminDrawer?.openDrawer()}
                  >
                    Gestione admin
                  </button>
                )}
              </div>
            ) : null}

            {/* Mobile menu trigger — solo mobile */}
            <button
              className={`nav-menu-btn ${menuOpen ? 'is-open' : ''}`}
              aria-label={menuOpen ? 'Chiudi menu' : 'Apri menu'}
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((v) => !v)}
              type="button"
            >
              <span className="nav-menu-label">{menuOpen ? '✕' : 'Menu'}</span>
            </button>
          </div>

          {/* Overlay full-screen nav — solo mobile */}
          {menuOpen && (
            <div className="nav-overlay" onClick={() => setMenuOpen(false)}>
              <div className="nav-overlay-inner" onClick={(e) => e.stopPropagation()}>
                <button className="nav-overlay-close" onClick={() => setMenuOpen(false)} type="button" aria-label="Chiudi">✕</button>
                <nav className="nav-overlay-links">
                  {!isAdmin ? (
                    <>
                      <Link href={immobiliHref} onClick={() => setMenuOpen(false)}>{t.properties}</Link>
                      <button type="button" onClick={() => { scrollTo('servizi'); setMenuOpen(false) }}>{t.services}</button>
                      <button type="button" onClick={() => { scrollTo('territorio'); setMenuOpen(false) }}>{t.theTerritory}</button>
                      {showTestimonials && <button type="button" onClick={() => { scrollTo('testimonianze'); setMenuOpen(false) }}>{t.testimonials}</button>}
                      <button type="button" onClick={() => { scrollTo('contatti'); setMenuOpen(false) }}>{t.contacts}</button>
                      <div className="nav-overlay-divider" />
                      <Link href="/login" onClick={() => setMenuOpen(false)} className="nav-overlay-secondary">{t.reservedArea}</Link>
                      <div className="nav-overlay-divider" />
                      <div className="nav-overlay-lang">
                        <button className={`nav-overlay-lang-btn${lang === 'it' ? ' is-active' : ''}`} type="button" onClick={() => { changeLang('it'); setMenuOpen(false) }}>🇮🇹 Italiano</button>
                        <button className={`nav-overlay-lang-btn${lang === 'en' ? ' is-active' : ''}`} type="button" onClick={() => { changeLang('en'); setMenuOpen(false) }}>🇬🇧 English</button>
                      </div>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="nav-overlay-admin-open"
                        onClick={() => {
                          adminDrawer?.openDrawer()
                          setMenuOpen(false)
                        }}
                      >
                        Gestione admin · menu
                      </button>
                      <Link href="/admin/dashboard" onClick={() => setMenuOpen(false)}>
                        Dashboard
                      </Link>
                      <Link href={immobiliHref} onClick={() => setMenuOpen(false)}>
                        {t.properties}
                      </Link>
                      <button type="button" onClick={() => { scrollTo('servizi'); setMenuOpen(false) }}>{t.services}</button>
                      <button type="button" onClick={() => { scrollTo('territorio'); setMenuOpen(false) }}>{t.theTerritory}</button>
                      {showTestimonials && <button type="button" onClick={() => { scrollTo('testimonianze'); setMenuOpen(false) }}>{t.testimonials}</button>}
                      <button type="button" onClick={() => { scrollTo('contatti'); setMenuOpen(false) }}>{t.contacts}</button>
                      <div className="nav-overlay-divider" />
                      <form action="/api/logout" method="POST" style={{ margin: 0 }}>
                        <button type="submit" className="nav-overlay-secondary" style={{ background: 'none', border: 0, padding: 0, font: 'inherit', cursor: 'pointer', textAlign: 'left' }}>
                          Esci
                        </button>
                      </form>
                      <p className="nav-overlay-secondary">
                        Apri il menu <strong>Gestione admin</strong> in alto a sinistra o tramite questo pulsante.
                      </p>
                    </>
                  )}
                </nav>
              </div>
            </div>
          )}
        </div>
      </header>

      {useCms && cmsContent ? (
        <PageRenderer
          content={cmsContent}
          context={{ isAdmin, immobili: properties as PropertyForBlocks[], propertyBasePath }}
          pageSlug="home"
        />
      ) : (
        <>
      {/* 1 ─── HERO ─── */}
      <section
        className={`hero-home${heroActive > 0 ? ' hero-home--slide' : ''}`}
        data-header-theme="dark"
        onMouseEnter={() => setHeroPaused(true)}
        onMouseLeave={() => setHeroPaused(false)}
        onTouchStart={onHeroTouchStart}
        onTouchEnd={onHeroTouchEnd}
      >
        <div className="hero-media" aria-hidden="true">
          <Image
            key={`hero-${lang}`}
            src="/images/hero/sfondo-home.jpg"
            alt=""
            fill
            priority
            className="hero-image"
            sizes="100vw"
          />
          <div className="hero-overlay" />
        </div>
        {heroItems.length > 0 && (
          <HeroPropertySlides
            items={heroItems}
            active={heroActive}
            total={heroTotal}
            lang={lang}
            basePath={propertyBasePath}
            onSelect={setHeroSlide}
          />
        )}
        <div className="site-width hero-inner">
          <div className="hero-copy">
            <h1 className="hero-title au d1">
              <span className="title-black"><EditableText i18nKey="heroTitle1" /></span>
              <br />
              <span className="title-orange"><EditableText i18nKey="heroTitle2" /></span>
            </h1>

            <div className="hero-actions au d2">
              <Link href={immobiliHref} className="btn-tc tap">
                {t.discoverProperties}
              </Link>
              <button type="button" onClick={() => scrollTo('contatti')} className="btn-ghost btn-ghost-white tap">
                {t.contactUs}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 2 ─── IMMOBILI IN EVIDENZA ─── */}
      <section id="immobili" className="section" data-header-theme="light">
        <div className="site-width">
          <div className="section-head section-head-left">
            <div data-scroll-anchor="immobili">
              <span className="eyebrow eyebrow-accent"><EditableText i18nKey="inEvidence" /></span>
              <h2 className="section-title section-title--featured au d1">
                <span className="title-black"><EditableText i18nKey="selectedProposals1" /></span>
                <br />
                <span className="title-orange"><EditableText i18nKey="selectedProposals2" /></span>
              </h2>
            </div>
            <div className="filter-tabs-wrap">
              <div className="filter-tabs">
                <button type="button" className={`filter-tab ${activeFilter === 'tutti' ? 'filter-tab--active' : ''}`} onClick={() => setActiveFilter('tutti')}>{t.filterAll}</button>
                <button type="button" className={`filter-tab ${activeFilter === 'vendita' ? 'filter-tab--active' : ''}`} onClick={() => setActiveFilter('vendita')}>{t.filterSale}</button>
                <button type="button" className={`filter-tab ${activeFilter === 'affitto' ? 'filter-tab--active' : ''}`} onClick={() => setActiveFilter('affitto')}>{t.filterRent}</button>
              </div>
              <div className="carousel-nav">
                <button type="button" className="carousel-btn" aria-label="Precedente" onClick={() => scrollCarousel(-1)}>←</button>
                <button type="button" className="carousel-btn" aria-label="Successivo" onClick={() => scrollCarousel(1)}>→</button>
              </div>
              <Link href={immobiliHref} className="btn-ghost tap">{t.viewAll}</Link>
              {isAdmin && (
                <Link href="/admin/immobili/gestione" className="btn-ghost" style={{ borderColor: '#c4622d', color: '#c4622d' }}>
                  ⚙ {t.manageProperties}
                </Link>
              )}
            </div>
          </div>

          {filteredProperties.length > 0 ? (
            <div className="property-carousel" ref={carouselRef}>
              {filteredProperties.map((property, idx) => {
                const slug = property.slug || String(property.id)
                return (
                  <PropertyCard
                    key={slug}
                    property={property}
                    index={idx}
                    propertyBasePath={propertyBasePath}
                    isAdmin={isAdmin && propertyBasePath.startsWith('/admin')}
                  />
                )
              })}
            </div>
          ) : safeProperties.length > 0 ? (
            <div className="empty-state-box">
              <p className="empty-state-title">{t.noPropertiesFilter}</p>
              <p className="empty-state-copy">Prova a selezionare un filtro diverso.</p>
            </div>
          ) : (
            <div className="empty-state-box">
              <p className="empty-state-title">{t.noPropertiesTitle}</p>
              <p className="empty-state-copy">{t.noPropertiesCopy}</p>
            </div>
          )}
        </div>
      </section>

      {/* 3 ─── I NOSTRI SERVIZI ─── */}
      {showServices && (
      <section id="servizi" className="section section--warm" data-header-theme="light">
        <div className="site-width">
          <div className="section-head section-head-left">
            <div data-scroll-anchor="servizi">
              <span className="eyebrow eyebrow-accent"><EditableText i18nKey="ourServices" /></span>
              <h2 className="section-title au d1">
                <span className="title-black"><EditableText i18nKey="serviceSubtitle1" /></span>
                <br />
                <span className="title-orange"><EditableText i18nKey="serviceSubtitle2" /></span>
              </h2>
            </div>

            <p className="section-copy au d2"><EditableText i18nKey="serviceCopy" /></p>
          </div>
          <div className="card-grid">
            {([
              ['service1Title', 'service1Body'],
              ['service2Title', 'service2Body'],
              ['service3Title', 'service3Body'],
            ] as const).map(([titleKey, bodyKey], i) => (
              <div key={titleKey} className={`service-card service-card--centered au d${i + 1}`}>
                <h3 className="svc-title"><EditableText i18nKey={titleKey} /></h3>
                <p className="svc-body"><EditableText i18nKey={bodyKey} /></p>
              </div>
            ))}
          </div>
        </div>
      </section>
      )}

      {/* 4 ─── TERRITORIO ─── */}
      {showTerritory && (
      <section id="territorio" className="territory-section" data-header-theme="light">
        <div className="site-width territory-grid">
          <div className="au d1" data-scroll-anchor="territorio">
            <span className="eyebrow eyebrow-accent"><EditableText i18nKey="theTerritory" /></span>
            <h2 className="territory-title">
              <span className="title-black"><EditableText i18nKey="livingInMonferrato" /></span>
              <br />
              <span className="title-orange"><EditableText i18nKey="meanChoosing" /></span>
              <br />
              <span className="title-orange"><EditableText i18nKey="qualityAndCharacter" /></span>
            </h2>

            <p className="territory-copy"><EditableText i18nKey="territoryCopy" /></p>
            <button type="button" onClick={() => document.getElementById('immobili')?.scrollIntoView({ behavior: 'smooth', block: 'start' })} className="btn-tc tap">
              {t.exploreProperties}
            </button>
          </div>
          <div className="territory-image-wrap au d2">
            <Image
              src="/images/hero/FotoPanorama.JPG"
              alt="Vista sul Monferrato"
              fill
              className="territory-image"
              style={{ objectPosition: 'center 35%' }}
              sizes="(max-width: 1024px) 100vw, 50vw"
            />
            <div className="territory-overlay" />
            <div className="territory-tag">
              <span className="dot" />
              <span>Vignale Monferrato · Piemonte</span>
            </div>
          </div>
        </div>
      </section>
      )}

      {/* 5 ─── RECENSIONI ─── */}
      {showTestimonials && (
      <section id="testimonianze" className="testimonials-section" data-header-theme="light">
        <div className="site-width">
          <div className="section-head section-head-left">
            <div data-scroll-anchor="testimonianze">
              <span className="eyebrow eyebrow-accent"><EditableText i18nKey="testimonials" /></span>
              <h2 className="section-title au">
                <span className="title-black"><EditableText i18nKey="whatClients1" /></span>
                <br />
                <span className="title-orange"><EditableText i18nKey="whatClients2" /></span>
              </h2>
            </div>

          </div>
          <div className="quote-grid">
            {testimonials.map((q, i) => (
              <blockquote key={i} className={`quote-card au d${i + 1}`}>
                <div className="quote-avatar">{q.initial}</div>
                <p className="quote-text">&ldquo;{q.text}&rdquo;</p>
                <footer className="quote-footer">{q.role}</footer>
              </blockquote>
            ))}
          </div>
        </div>
      </section>
      )}

<AboutSection lang={lang} />

      {/* ─── VUOI VENDERE? ─── */}
      <section data-header-theme="light" style={{ padding: '3.5rem 0', background: '#f5f3f0' }}>
        <div className="site-width" style={{ textAlign: 'center' }}>
          <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 'clamp(1.6rem, 4vw, 2.3rem)', margin: '0 0 .7rem', color: '#0c0c0a' }}>
            {lang === 'en' ? 'Do you want to sell your home?' : 'Vuoi vendere casa?'}
          </h2>
          <p style={{ margin: '0 auto 1.4rem', maxWidth: '34rem', lineHeight: 1.6, color: '#55504a' }}>
            {lang === 'en' ? 'Tell us about it: we will talk about its value and how to sell it.' : 'Raccontacela: parliamo del suo valore e di come venderla.'}
          </p>
          <a className="tap" href={sellHref} target="_blank" rel="noopener noreferrer" style={{ display: 'inline-block', padding: '.95rem 1.8rem', borderRadius: '999px', background: '#c4622d', color: '#fff', fontWeight: 800, textDecoration: 'none' }}>
            {lang === 'en' ? 'Ask for a valuation' : 'Richiedi una valutazione'}
          </a>
        </div>
      </section>

      {/* 6 ─── NUMERI — striscia chiara prima dei contatti ─── */}
      {showStats && (
      <section className="proof-section" data-header-theme="light">
        <div className="site-width">
          <div className="proof-grid">
            {stats.map((item, i) => (
              <div key={item.label} className={`proof-item au d${i + 1}`}>
                <div className="proof-n">{item.n}<span>{item.suffix}</span></div>
                <div className="proof-label">{item.label}</div>
              </div>
            ))}
          </div>
        </div>
      </section>
      )}
        </>
      )}

    </main>
  )
}
