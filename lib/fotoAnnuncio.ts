/** Foto nel modulo di modifica: elenco ordinato in cui la prima è la copertina. */
export type PhotoRow = { id: string; filename: string; ordine: number }

export type EditSlot =
  | { kind: 'saved'; photoId: string | null; filename: string }
  | { kind: 'pending'; tempId: string; file: File; preview: string }

export function buildEditSlots(cover: string | null, photos: PhotoRow[]): EditSlot[] {
  const sorted = [...photos].sort((a, b) => a.ordine - b.ordine)
  const saved = (p: PhotoRow): EditSlot => ({ kind: 'saved', photoId: p.id, filename: p.filename })
  if (!cover) return sorted.map(saved)
  return [
    { kind: 'saved', photoId: sorted.find(p => p.filename === cover)?.id ?? null, filename: cover },
    ...sorted.filter(p => p.filename !== cover).map(saved),
  ]
}

/** Limite prudente: su Vercel una richiesta oltre 4,5 MB viene rifiutata prima di arrivare al sito. */
export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024
const MAX_LATO = 2560

/** Rimpicciolisce nel browser le foto troppo pesanti per essere inviate; le altre passano così come sono. */
export async function preparaFoto(file: File): Promise<File> {
  if (file.size <= MAX_UPLOAD_BYTES) return file
  const troppoGrande = new Error(`${file.name}: foto troppo pesante, salvala più piccola e riprova`)
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    throw troppoGrande
  }
  const scala = Math.min(1, MAX_LATO / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scala)
  canvas.height = Math.round(bitmap.height * scala)
  const ctx = canvas.getContext('2d')
  if (!ctx) throw troppoGrande
  // Il JPEG non ha trasparenza: senza fondo bianco i PNG trasparenti diventano neri.
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  const blob = await new Promise<Blob | null>(ok => canvas.toBlob(ok, 'image/jpeg', 0.88))
  if (!blob || blob.size > MAX_UPLOAD_BYTES) throw troppoGrande
  return new File([blob], file.name.replace(/\.[^.]*$/, '') + '.jpg', { type: 'image/jpeg' })
}

/** Carica una foto per richiesta, così il peso totale non conta. Restituisce la riga salvata. */
export async function caricaFoto(immobileId: string, file: File): Promise<PhotoRow> {
  const fd = new FormData()
  fd.append('photos', await preparaFoto(file))
  const res = await fetch(`/api/admin/immobili/${immobileId}/photos/upload`, { method: 'POST', body: fd })
  const data = (await res.json().catch(() => ({}))) as { error?: string; errors?: string[]; photos?: PhotoRow[] }
  const row = data.photos?.[0]
  if (!res.ok || !row) throw new Error(data.errors?.[0] ?? data.error ?? `${file.name}: caricamento non riuscito`)
  return row
}
