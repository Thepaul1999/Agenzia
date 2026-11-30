import { NextResponse } from 'next/server'
import { clientIp, rateLimited } from '@/lib/rateLimit'

export async function GET(request: Request) {
  if (rateLimited(`geo:${clientIp(request.headers)}`, 30, 60_000)) {
    return NextResponse.json({ error: 'Troppe richieste' }, { status: 429 })
  }
  const { searchParams } = new URL(request.url)
  const q = searchParams.get('q')
  if (!q || q.length > 200) return NextResponse.json({ error: 'Parametro q mancante' }, { status: 400 })

  const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&format=json&limit=1&countrycodes=it`

  const res = await fetch(url, {
    headers: { 'User-Agent': 'AgenziaImmobiliareMonferrato/1.0' },
  })
  if (!res.ok) return NextResponse.json({ error: 'Errore geocoding' }, { status: 502 })

  const data = await res.json()
  if (!data.length) return NextResponse.json({ error: 'Indirizzo non trovato' }, { status: 404 })

  const { lat, lon, display_name } = data[0]
  return NextResponse.json({ lat: parseFloat(lat), lng: parseFloat(lon), display_name })
}
