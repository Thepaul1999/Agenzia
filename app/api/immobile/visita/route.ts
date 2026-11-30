import { NextResponse } from 'next/server'
import { createAdminClient, createClient } from '@/lib/server'
import { clientIp, rateLimited } from '@/lib/rateLimit'

export async function POST(request: Request) {
  try {
    const body = await request.json()
    const { immobileId }: { immobileId: string } = body

    if (typeof immobileId !== 'string' || !/^[0-9a-f-]{36}$/i.test(immobileId)) {
      return NextResponse.json({ error: 'immobileId mancante' }, { status: 400 })
    }
    // Una visita per immobile ogni 10 minuti dallo stesso indirizzo.
    if (rateLimited(`view:${clientIp(request.headers)}:${immobileId}`, 1, 10 * 60_000)) {
      return NextResponse.json({ ok: true })
    }

    const supabase = await createClient()

    const { error: rpcError } = await supabase.rpc('increment_viste', {
      immobile_id: immobileId,
    })
    if (rpcError) {
      return NextResponse.json({ error: 'Errore interno' }, { status: 500 })
    }
    const counted = true
    if (counted) {
      try {
        if (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_SECRET_KEY) {
          const admin = createAdminClient()
          await admin.from('immobile_visite_log').insert({ immobile_id: immobileId })
        }
      } catch {
        /* tabella non migrata */
      }
    }

    return NextResponse.json({ ok: true })
  } catch {
    return NextResponse.json({ error: 'Errore interno' }, { status: 500 })
  }
}
