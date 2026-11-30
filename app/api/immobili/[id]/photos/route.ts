import { NextResponse } from 'next/server'
import { createClient } from '@/lib/server'

type Params = { params: Promise<{ id: string }> }

export async function GET(request: Request, { params }: Params) {
  try {
    const { id: immobileId } = await params
    const supabase = await createClient()

    // First verify the property exists and is published
    const { data: immobile } = await supabase
      .from('immobili_pubblici')
      .select('id')
      .eq('id', immobileId)
      .eq('pubblicato', true)
      .single()

    if (!immobile) {
      return NextResponse.json({ error: 'Property not found' }, { status: 404 })
    }

    // Fetch photos for the property
    const { data: photos, error } = await supabase
      .from('immobili_foto')
      .select('id, filename, ordine')
      .eq('immobile_id', immobileId)
      .order('ordine', { ascending: true })

    if (error) {
      return NextResponse.json({ error: 'Errore interno' }, { status: 500 })
    }

    return NextResponse.json({ photos: photos || [] })
  } catch (err) {
    console.error('Get photos error:', err)
    return NextResponse.json({ error: 'Errore interno' }, { status: 500 })
  }
}
