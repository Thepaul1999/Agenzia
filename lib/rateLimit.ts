/**
 * Limite di richieste per indirizzo IP.
 * La memoria vale per la singola istanza del server: ferma gli abusi semplici, non un attacco distribuito.
 */
const hits = new Map<string, { n: number; reset: number }>()

export function clientIp(headers: Headers): string {
  return headers.get('x-real-ip') ?? headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'sconosciuto'
}

export function rateLimited(key: string, max: number, windowMs: number): boolean {
  const now = Date.now()
  if (hits.size > 5000) {
    for (const [k, v] of hits) if (v.reset <= now) hits.delete(k)
  }
  const entry = hits.get(key)
  if (!entry || entry.reset <= now) {
    hits.set(key, { n: 1, reset: now + windowMs })
    return false
  }
  entry.n += 1
  return entry.n > max
}