import { NextResponse } from 'next/server'
import { createClient } from '@/lib/server'
import { isAdminSession } from '@/lib/adminSession'

type Params = { params: Promise<{ id: string }> }

/** Full ordered list: [copertina, ...galleria]. Sincronizza DB, storage e ordini. */
export async function POST(request: Request, { params }: Params) {
  try {
    const isAdmin = await isAdminSession()
    if (!isAdmin) {
      return NextResponse.json({ error: 'Non autorizzato' }, { status: 401 })
    }

    const { id: immobileId } = await params
    const body = await request.json()
    const order = body.order as string[] | undefined
    if (!Array.isArray(order) || order.length === 0) {
      return NextResponse.json({ error: 'order richiesto (almeno una foto)' }, { status: 400 })
    }

    const supabase = await createClient()
    const { data: imm, error: immErr } = await supabase
      .from('immobili')
      .select('immaginecopertina')
      .eq('id', immobileId)
      .single()
    if (immErr || !imm) {
      return NextResponse.json({ error: 'Immobile non trovato' }, { status: 404 })
    }

    const { data: rows, error: rowsErr } = await supabase
      .from('immobili_foto')
      .select('id, filename')
      .eq('immobile_id', immobileId)
    if (rowsErr) return NextResponse.json({ error: rowsErr.message }, { status: 500 })

    const oldAll = new Set<string>(rows.map((r) => r.filename))
    if (imm.immaginecopertina) oldAll.add(imm.immaginecopertina)

    if (new Set(order).size !== order.length || order.some((fn) => !oldAll.has(fn))) {
      return NextResponse.json(
        { error: 'Le foto sono cambiate nel frattempo: ricarica la pagina e riprova' },
        { status: 400 },
      )
    }

    const { error: updErr } = await supabase
      .from('immobili')
      .update({ immaginecopertina: order[0] })
      .eq('id', immobileId)
    if (updErr) return NextResponse.json({ error: updErr.message }, { status: 500 })

    // La posizione nella lista vale per tutte le righe, copertina compresa.
    for (const [i, filename] of order.entries()) {
      const existing = rows.find((r) => r.filename === filename)
      const { error } = existing
        ? await supabase.from('immobili_foto').update({ ordine: i }).eq('id', existing.id)
        : i === 0
          ? { error: null } // copertina senza riga in galleria: basta il campo sull'immobile
          : await supabase.from('immobili_foto').insert({ immobile_id: immobileId, filename, ordine: i })
      if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    }

    const keep = new Set(order)
    const removedRows = rows.filter((r) => !keep.has(r.filename)).map((r) => r.id)
    if (removedRows.length > 0) {
      const { error } = await supabase.from('immobili_foto').delete().in('id', removedRows)
      if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    }

    // I file si tolgono per ultimi: se qualcosa va storto prima, nessuna foto è persa.
    const removedFiles = [...oldAll].filter((fn) => !keep.has(fn))
    if (removedFiles.length > 0) {
      const { error } = await supabase.storage.from('immobili').remove(removedFiles)
      if (error) console.error('Foto non rimosse dall’archivio:', error.message)
    }

    return NextResponse.json({ success: true })
  } catch (err) {
    console.error('sync-layout:', err)
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
