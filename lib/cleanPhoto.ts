import sharp from 'sharp'

/**
 * Prepara una foto prima di salvarla: toglie i dati nascosti dello scatto
 * (posizione GPS compresa) dopo averla raddrizzata secondo l'orientamento.
 */
export async function cleanPhoto(input: ArrayBuffer, contentType: string): Promise<Uint8Array> {
  if (contentType === 'application/pdf') return new Uint8Array(input)
  if (contentType === 'image/heic' || contentType === 'image/heif') {
    throw new Error('Formato HEIC non supportato: salva la foto come JPEG e ricaricala')
  }
  const image = sharp(Buffer.from(input)).rotate()
  if (contentType === 'image/png') return image.png().toBuffer()
  if (contentType === 'image/webp') return image.webp({ quality: 90 }).toBuffer()
  return image.jpeg({ quality: 90 }).toBuffer()
}
