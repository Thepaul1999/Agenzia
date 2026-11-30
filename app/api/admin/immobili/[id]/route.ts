import { NextResponse } from 'next/server'
import { cleanPhoto } from '@/lib/cleanPhoto'
import { createClient } from '@/lib/server'
import { applyPrivacyJitter, geocodeItaliaAddress } from '@/lib/geocodeServer'
import { isAdminSession } from '@/lib/adminSession'
import { sanitizeCaratteristiche } from '@/lib/caratteristiche'

type Params = { params: Promise<{ id: string }> }

export async function GET(_request: Request, { params }: Params) {
  try {
    const isAdmin = await isAdminSession()
    if (!isAdmin) {
      return NextResponse.json({ error: 'Non autorizzato' }, { status: 401 })
    }

    const { id } = await params
    const supabase = await createClient()

    const { data: immobile, error } = await supabase
      .from('immobili')
      .select('id, titolo, titolo_en, slug, citta, prezzo, descrizione, descrizione_en, featured, pubblicato, stato, tipo_contratto, indirizzo, lat, lng, posizione_approssimativa, mostra_posizione, caratteristiche, mq, locali, immaginecopertina')
      .eq('id', id)
      .single()

    if (error || !immobile) {
      return NextResponse.json({ error: 'Immobile non trovato' }, { status: 404 })
    }

    return NextResponse.json({ immobile })
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}

export async function PATCH(request: Request, { params }: Params) {
  try {
    const isAdmin = await isAdminSession()
    if (!isAdmin) {
      return NextResponse.json({ error: 'Non autorizzato' }, { status: 401 })
    }

    const { id } = await params
    const supabase = await createClient()
    const update: Record<string, unknown> = {}
    let uploadError: string | null = null // ← Traccia errore upload

    const contentType = request.headers.get('content-type') ?? ''

    if (contentType.includes('multipart/form-data')) {
      const formData = await request.formData()

      const allowed = ['titolo', 'titolo_en', 'citta', 'prezzo', 'descrizione', 'descrizione_en',
                       'featured', 'pubblicato', 'stato', 'indirizzo',
                       'posizione_approssimativa', 'mostra_posizione', 'caratteristiche', 'mq', 'locali', 'tipo_contratto', 'lat', 'lng']

      for (const key of allowed) {
        const val = formData.get(key)
        if (val === null) continue
        if (key === 'prezzo' || key === 'mq' || key === 'locali' || key === 'lat' || key === 'lng') {
          if (val === '' || String(val).trim() === '') continue
          const n = Number(val)
          if (!Number.isFinite(n)) continue
          update[key] = n
        } else if (key === 'featured' || key === 'pubblicato' || key === 'posizione_approssimativa') {
          update[key] = val === 'true'
        } else if (key === 'caratteristiche') {
          const c = sanitizeCaratteristiche(val)
          update[key] = Object.keys(c).length ? c : null
        } else if (key === 'mostra_posizione') {
          const v = String(val).trim()
          update[key] = v === 'paese' || v === 'nascosta' ? v : 'mappa'
        } else {
          update[key] = String(val).trim() || null
        }
      }

      // Handle image upload
      const foto = formData.get('foto_copertina') as File | null

      if (foto && foto.size > 0) {
        // Validazioni file
        const MAX_SIZE = 10 * 1024 * 1024 // 10MB
        const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp']

        if (foto.size > MAX_SIZE) {
          uploadError = `Foto troppo grande: ${(foto.size / 1024 / 1024).toFixed(1)}MB (max 10MB)`
        } else if (!ALLOWED_TYPES.includes(foto.type)) {
          uploadError = `Formato non supportato: ${foto.type}. Usa JPEG, PNG o WebP`
        } else {
          const ext = foto.name.split('.').pop()?.toLowerCase() || 'jpg'
          const ALLOWED_EXTS = ['jpg', 'jpeg', 'png', 'webp']
          if (!ALLOWED_EXTS.includes(ext)) {
            uploadError = `Estensione non valida: .${ext}`
          } else {
            const filename = `${id}-${Date.now()}.${ext}`
            const arrayBuf = await foto.arrayBuffer()
            const { error: supabaseError } = await supabase.storage
              .from('immobili')
              .upload(filename, await cleanPhoto(arrayBuf, foto.type), { contentType: foto.type, upsert: true })

            if (supabaseError) {
              console.error('Supabase upload error:', supabaseError)
              uploadError = `Errore upload: ${supabaseError.message || 'Sconosciuto'}`
            } else {
              update['immaginecopertina'] = filename
              console.log(`✓ Foto aggiornata: ${filename}`)
            }
          }
        }
      }

      // Handle planimetria upload
      const planimetria = formData.get('planimetria') as File | null

      if (planimetria && planimetria.size > 0) {
        const MAX_SIZE = 50 * 1024 * 1024 // 50MB
        const ALLOWED_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp']

        if (planimetria.size > MAX_SIZE) {
          uploadError = `Planimetria troppo grande: ${(planimetria.size / 1024 / 1024).toFixed(1)}MB (max 50MB)`
        } else if (!ALLOWED_TYPES.includes(planimetria.type)) {
          uploadError = `Formato non supportato: ${planimetria.type}. Usa PDF, JPEG, PNG o WebP`
        } else {
          const ext = planimetria.name.split('.').pop()?.toLowerCase() || 'pdf'
          const ALLOWED_EXTS = ['pdf', 'jpg', 'jpeg', 'png', 'webp']
          if (!ALLOWED_EXTS.includes(ext)) {
            uploadError = `Estensione non valida: .${ext}`
          } else {
            const filename = `${id}-plan-${Date.now()}.${ext}`
            const arrayBuf = await planimetria.arrayBuffer()
            const { error: supabaseError } = await supabase.storage
              .from('immobili')
              .upload(filename, await cleanPhoto(arrayBuf, planimetria.type), { contentType: planimetria.type, upsert: true })

            if (supabaseError) {
              console.error('Supabase planimetria upload error:', supabaseError)
              uploadError = `Errore upload planimetria: ${supabaseError.message || 'Sconosciuto'}`
            } else {
              update['planimetria'] = filename
              console.log(`✓ Planimetria aggiornata: ${filename}`)
            }
          }
        }
      }
    } else {
      const body = await request.json()
      const strFields = ['titolo', 'titolo_en', 'citta', 'descrizione', 'descrizione_en',
                         'stato', 'indirizzo', 'tipo_contratto', 'immaginecopertina'] as const
      const numFields = ['prezzo', 'lat', 'lng', 'mq', 'locali'] as const
      const boolFields = ['featured', 'pubblicato', 'posizione_approssimativa'] as const

      for (const key of strFields) {
        if (!(key in body)) continue
        update[key] = body[key]
      }
      for (const key of numFields) {
        if (!(key in body)) continue
        update[key] = body[key] === '' || body[key] === null ? null : Number(body[key])
      }
      for (const key of boolFields) {
        if (!(key in body)) continue
        update[key] = body[key]
      }
      if ('mostra_posizione' in body) {
        update.mostra_posizione =
          body.mostra_posizione === 'paese' || body.mostra_posizione === 'nascosta' ? body.mostra_posizione : 'mappa'
      }
      if ('caratteristiche' in body) {
        const c = sanitizeCaratteristiche(body.caratteristiche)
        update.caratteristiche = Object.keys(c).length ? c : null
      }
    }

    if (Object.keys(update).length === 0) {
      return NextResponse.json({ error: 'Nessun campo da aggiornare' }, { status: 400 })
    }

    const latRaw = update.lat
    const lngRaw = update.lng
    const hasClientCoords =
      typeof latRaw === 'number' &&
      typeof lngRaw === 'number' &&
      Number.isFinite(latRaw) &&
      Number.isFinite(lngRaw)

    if (hasClientCoords) {
      const approx = update.posizione_approssimativa !== false
      const pos = approx ? applyPrivacyJitter(latRaw, lngRaw, id) : { lat: latRaw, lng: lngRaw }
      update.lat = pos.lat
      update.lng = pos.lng
    } else {
      const addr = String(update.indirizzo ?? '').trim()
      const city = String(update.citta ?? '').trim()
      if (addr || city) {
        const geo = await geocodeItaliaAddress({ indirizzo: addr || null, citta: city || null })
        if (geo) {
          const approx = update.posizione_approssimativa !== false
          const pos = approx ? applyPrivacyJitter(geo.lat, geo.lng, id) : geo
          update.lat = pos.lat
          update.lng = pos.lng
        }
      }
    }

    const { error } = await supabase.from('immobili').update(update).eq('id', id)
    if (error) {
      console.error('Supabase update error:', error)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    // Risposta con optional warning se upload fallito
    const response: any = { success: true }
    if (uploadError) {
      response.warning = uploadError
    }
    return NextResponse.json(response)
  } catch (err) {
    console.error('PATCH error:', err)
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}

export async function DELETE(_request: Request, { params }: Params) {
  try {
    const isAdmin = await isAdminSession()
    if (!isAdmin) {
      return NextResponse.json({ error: 'Non autorizzato' }, { status: 401 })
    }

    const { id } = await params
    const supabase = await createClient()

    // Copertina e foto della galleria: vanno tolte anche dall'archivio.
    const { data: imm } = await supabase
      .from('immobili')
      .select('immaginecopertina')
      .eq('id', id)
      .single()
    const { data: gallery } = await supabase
      .from('immobili_foto')
      .select('filename')
      .eq('immobile_id', id)

    const { error } = await supabase.from('immobili').delete().eq('id', id)
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    const files = [imm?.immaginecopertina, ...(gallery ?? []).map(g => g.filename)].filter(
      (f): f is string => Boolean(f),
    )
    if (files.length > 0) {
      const { error: removeError } = await supabase.storage.from('immobili').remove(files)
      if (removeError) console.error('Foto non rimosse:', removeError.message)
    }

    return NextResponse.json({ success: true })
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
