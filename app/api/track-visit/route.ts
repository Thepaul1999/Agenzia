import { NextResponse } from 'next/server'
import { createClient } from '@/lib/server'
import { clientIp, rateLimited } from '@/lib/rateLimit'

export async function POST(request: Request) {
  try {
    if (rateLimited(`visit:${clientIp(request.headers)}`, 60, 60_000)) {
      return NextResponse.json({ error: 'Troppe richieste' }, { status: 429 })
    }
    const body = await request.json()
    const { path }: { path: string } = body

    if (typeof path !== 'string' || !path || path.length > 300) {
      return NextResponse.json({ error: 'path mancante' }, { status: 400 })
    }

    const supabase = await createClient()

    const { error } = await supabase
      .from('visite_sito')
      .insert({ path })

    if (error) {
      return NextResponse.json({ error: 'Errore interno' }, { status: 500 })
    }

    return NextResponse.json({ ok: true })
  } catch {
    return NextResponse.json({ error: 'Errore interno' }, { status: 500 })
  }
}
