import { NextResponse } from 'next/server'
import { createClient } from '@/lib/server'
import { isAdminSession } from '@/lib/adminSession'

type Params = { params: Promise<{ id: string }> }

export async function GET(request: Request, { params }: Params) {
  try {
    if (!(await isAdminSession())) {
      return NextResponse.json({ error: 'Non autorizzato' }, { status: 401 })
    }
    const { id: immobileId } = await params
    const supabase = await createClient()

    const { data: photos, error } = await supabase
      .from('immobili_foto')
      .select('id, filename, ordine')
      .eq('immobile_id', immobileId)
      .order('ordine', { ascending: true })

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({ photos: photos || [] })
  } catch (err) {
    console.error('Get photos error:', err)
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
