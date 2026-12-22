import { NextResponse } from 'next/server'
import { createClient } from '@/lib/server'
import { isAdminSession } from '@/lib/adminSession'

type Params = { params: Promise<{ id: string; photoId: string }> }

export async function DELETE(request: Request, { params }: Params) {
  try {
    const isAdmin = await isAdminSession()
    if (!isAdmin) {
      return NextResponse.json({ error: 'Non autorizzato' }, { status: 401 })
    }

    const { id: immobileId, photoId } = await params
    const supabase = await createClient()

    // Get foto record
    const { data: fotoRecord, error: fetchError } = await supabase
      .from('immobili_foto')
      .select('filename')
      .eq('id', photoId)
      .eq('immobile_id', immobileId)
      .single()

    if (fetchError || !fotoRecord) {
      return NextResponse.json({ error: 'Foto non trovata' }, { status: 404 })
    }

    // Se era la copertina, prende il suo posto la foto successiva.
    const { data: imm, error: immError } = await supabase
      .from('immobili')
      .select('immaginecopertina')
      .eq('id', immobileId)
      .single()
    if (immError) return NextResponse.json({ error: immError.message }, { status: 500 })

    if (imm.immaginecopertina === fotoRecord.filename) {
      const { data: next, error: nextError } = await supabase
        .from('immobili_foto')
        .select('filename')
        .eq('immobile_id', immobileId)
        .neq('id', photoId)
        .order('ordine', { ascending: true })
        .limit(1)
      if (nextError) return NextResponse.json({ error: nextError.message }, { status: 500 })
      const { error: coverError } = await supabase
        .from('immobili')
        .update({ immaginecopertina: next[0]?.filename ?? null })
        .eq('id', immobileId)
      if (coverError) return NextResponse.json({ error: coverError.message }, { status: 500 })
    }

    const { error: dbError } = await supabase.from('immobili_foto').delete().eq('id', photoId)
    if (dbError) {
      return NextResponse.json({ error: dbError.message }, { status: 500 })
    }

    // Il file si toglie per ultimo: se qualcosa va storto prima, la foto non è persa.
    const { error: storageError } = await supabase.storage.from('immobili').remove([fotoRecord.filename])
    if (storageError) console.error('Storage delete error:', storageError)

    console.log(`✓ Foto eliminata: ${fotoRecord.filename}`)
    return NextResponse.json({ success: true })
  } catch (err) {
    console.error('Delete photo error:', err)
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
