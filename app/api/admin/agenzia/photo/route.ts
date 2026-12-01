import { NextResponse } from 'next/server'
import { createClient } from '@/lib/server'
import { isAdminSession } from '@/lib/adminSession'
import { cleanPhoto } from '@/lib/cleanPhoto'

const TYPES: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }

export async function POST(request: Request) {
  if (!(await isAdminSession())) {
    return NextResponse.json({ error: 'Non autorizzato' }, { status: 401 })
  }
  const file = (await request.formData()).get('photo')
  if (!(file instanceof File) || !TYPES[file.type] || file.size > 4 * 1024 * 1024) {
    return NextResponse.json({ error: 'Usa una foto JPEG, PNG o WebP sotto i 4 MB' }, { status: 400 })
  }
  const supabase = await createClient()
  const name = `agenzia/titolare-${Date.now()}.${TYPES[file.type]}`
  const { error } = await supabase.storage
    .from('immobili')
    .upload(name, await cleanPhoto(await file.arrayBuffer(), file.type), { contentType: file.type })
  if (error) return NextResponse.json({ error: 'Caricamento non riuscito' }, { status: 500 })
  return NextResponse.json({ url: supabase.storage.from('immobili').getPublicUrl(name).data.publicUrl })
}
