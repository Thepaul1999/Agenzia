/**
 * Supabase finto per i test: un Postgres vero in memoria (PGlite) con le migrazioni del progetto
 * e le stesse regole di accesso, dietro alle poche rotte HTTP che il sito usa.
 * Nessun contatto con la produzione.
 */
import { createServer, type IncomingMessage } from 'node:http'
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'

export const CHIAVE_PUBBLICA = 'chiave-pubblica-finta'
export const CHIAVE_SERVER = 'chiave-server-finta'
export const EMAIL_ADMIN = 'admin@example.test'

const b64 = (v: unknown) => Buffer.from(JSON.stringify(v)).toString('base64url')
export const tokenPer = (email: string) =>
  `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: '00000000-0000-4000-8000-000000000001', email, role: 'authenticated', exp: 4102444800 })}.firma`

type Claims = { email?: string; role?: string; sub?: string }
type Esito = { status: number; body?: unknown }

const id = (s: string) => {
  if (!/^[a-z_][a-z0-9_]*$/.test(s)) throw new Error(`Nome non valido: ${s}`)
  return `"${s}"`
}

async function leggiCorpo(req: IncomingMessage) {
  const parti: Buffer[] = []
  for await (const c of req) parti.push(c as Buffer)
  return Buffer.concat(parti)
}

export async function avviaFintoSupabase(porta = 0) {
  const db = await PGlite.create({ extensions: { pgcrypto } })
  await db.exec(readFileSync(path.join(__dirname, 'base.sql'), 'utf8'))
  const cartella = path.join(__dirname, '../../supabase/migrations')
  for (const f of readdirSync(cartella).filter(f => f.endsWith('.sql')).sort()) {
    await db.exec(readFileSync(path.join(cartella, f), 'utf8'))
  }
  await db.query('insert into public.admin_users (email, is_admin) values ($1, true)', [EMAIL_ADMIN])

  const file = new Map<string, Buffer>()
  /** Rotte che devono fallire, es. "GET /rest/v1/immobili_foto". */
  const guasti = new Set<string>()

  function identita(req: IncomingMessage): { ruolo: string; claims: Claims } {
    const token = (req.headers.authorization ?? '').replace(/^Bearer /, '')
    if (token === CHIAVE_SERVER) return { ruolo: 'service_role', claims: {} }
    if (token.split('.').length === 3) {
      return { ruolo: 'authenticated', claims: JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString()) }
    }
    return { ruolo: 'anon', claims: {} }
  }

  function come<T>(req: IncomingMessage, sql: string, valori: unknown[] = []): Promise<T[]> {
    const { ruolo, claims } = identita(req)
    return db.transaction(async tx => {
      await tx.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(claims)])
      await tx.exec(`set local role ${ruolo}`)
      if (!/^select|returning/.test(sql)) return (await tx.query<T>(sql, valori)).rows
      // In JSON, come PostgREST: così i numeri arrivano al sito come numeri e non come testo.
      const { rows } = await tx.query<{ r: T }>(`with r as (${sql}) select to_jsonb(r) as r from r`, valori)
      return rows.map(x => x.r)
    })
  }

  async function rest(req: IncomingMessage, url: URL, corpo: Buffer): Promise<Esito> {
    const nome = url.pathname.replace('/rest/v1/', '')
    if (nome.startsWith('rpc/')) {
      const args = JSON.parse(corpo.toString() || '{}') as Record<string, unknown>
      const chiavi = Object.keys(args)
      await come(req, `select public.${id(nome.slice(4))}(${chiavi.map((k, i) => `${id(k)} => $${i + 1}`).join(', ')})`, Object.values(args))
      return { status: 204 }
    }

    const tabella = `public.${id(nome)}`
    const valori: unknown[] = []
    const condizioni: string[] = []
    for (const [k, v] of url.searchParams) {
      if (['select', 'order', 'limit', 'columns', 'offset', 'on_conflict'].includes(k)) continue
      const op = v.slice(0, v.indexOf('.'))
      const arg = v.slice(v.indexOf('.') + 1)
      if (op === 'in') {
        valori.push(arg.slice(1, -1).split(',').map(x => x.replace(/^"|"$/g, '')))
        condizioni.push(`${id(k)}::text = any($${valori.length}::text[])`)
      } else if (op === 'gte') {
        valori.push(arg)
        condizioni.push(`${id(k)} >= $${valori.length}::timestamptz`)
      } else {
        const sqlOp = { eq: '=', neq: '<>', like: 'like' }[op]
        if (!sqlOp) throw new Error(`Filtro non previsto dal finto Supabase: ${v}`)
        valori.push(op === 'like' ? arg.replaceAll('*', '%') : arg)
        condizioni.push(`${id(k)}::text ${sqlOp} $${valori.length}`)
      }
    }
    const dove = condizioni.length ? ` where ${condizioni.join(' and ')}` : ''
    const sel = (url.searchParams.get('select') ?? '*').replace(/\s/g, '')
    const colonne = sel === '*' ? '*' : sel.split(',').map(id).join(', ')
    const ritorna = (req.headers.prefer ?? '').includes('return=representation') ? ` returning ${colonne}` : ''

    let righe: unknown[]
    if (req.method === 'GET') {
      const ordine = url.searchParams.get('order')
      const limite = url.searchParams.get('limit')
      righe = await come(
        req,
        `select ${colonne} from ${tabella}${dove}` +
          (ordine ? ` order by ${ordine.split(',').map(o => `${id(o.split('.')[0])} ${o.includes('.desc') ? 'desc' : 'asc'}`).join(', ')}` : '') +
          (limite ? ` limit ${Number(limite)}` : ''),
        valori,
      )
    } else if (req.method === 'DELETE') {
      righe = await come(req, `delete from ${tabella}${dove}${ritorna}`, valori)
    } else {
      const dati = JSON.parse(corpo.toString())
      const riga = Array.isArray(dati) ? dati[0] : dati
      const cols = Object.keys(riga).map(id).join(', ')
      valori.push(JSON.stringify(riga))
      const nuova = `select ${cols} from jsonb_populate_record(null::${tabella}, $${valori.length}::jsonb)`
      righe =
        req.method === 'POST'
          ? await come(req, `insert into ${tabella} (${cols}) ${nuova}${ritorna}`, valori)
          : await come(req, `update ${tabella} set (${cols}) = (${nuova})${dove}${ritorna}`, valori)
    }

    if ((req.headers.accept ?? '').includes('vnd.pgrst.object')) {
      if (righe.length !== 1) return { status: 406, body: { code: 'PGRST116', message: `${righe.length} righe` } }
      return { status: 200, body: righe[0] }
    }
    return req.method === 'GET' || ritorna ? { status: 200, body: righe } : { status: 204 }
  }

  async function storage(req: IncomingMessage, url: URL, corpo: Buffer): Promise<Esito> {
    const resto = decodeURIComponent(url.pathname.replace('/storage/v1/object/', ''))
    if (req.method === 'DELETE') {
      const { prefixes } = JSON.parse(corpo.toString()) as { prefixes: string[] }
      const tolti = await come<{ name: string }>(req, 'delete from storage.objects where bucket_id = $1 and name = any($2::text[]) returning name', [resto, prefixes])
      for (const t of tolti) file.delete(t.name)
      return { status: 200, body: tolti }
    }
    const [bucket, ...pezzi] = resto.split('/')
    const nome = pezzi.join('/')
    const sovrascrivi = req.headers['x-upsert'] === 'true'
    await come(
      req,
      `insert into storage.objects (bucket_id, name) values ($1, $2)${sovrascrivi ? ' on conflict (bucket_id, name) do update set name = excluded.name' : ''}`,
      [bucket, nome],
    )
    file.set(nome, corpo)
    return { status: 200, body: { Id: nome, Key: `${bucket}/${nome}` } }
  }

  const server = createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', 'http://finto')
    const corpo = await leggiCorpo(req)
    let esito: Esito
    try {
      if (guasti.has(`${req.method} ${url.pathname}`)) {
        esito = { status: 500, body: { message: 'guasto simulato' } }
      } else if (url.pathname.startsWith('/storage/v1/object/public/immobili/')) {
        const f = file.get(decodeURIComponent(url.pathname.replace('/storage/v1/object/public/immobili/', '')))
        res.writeHead(f ? 200 : 404, { 'content-type': 'image/jpeg' })
        res.end(f)
        return
      } else if (url.pathname === '/auth/v1/user') {
        const { claims } = identita(req)
        esito = claims.email
          ? { status: 200, body: { id: claims.sub, email: claims.email, aud: 'authenticated', role: 'authenticated' } }
          : { status: 401, body: { message: 'non collegato' } }
      } else if (url.pathname.startsWith('/rest/v1/')) {
        esito = await rest(req, url, corpo)
      } else if (url.pathname.startsWith('/storage/v1/object/')) {
        esito = await storage(req, url, corpo)
      } else {
        esito = { status: 404, body: { message: 'rotta non prevista' } }
      }
    } catch (e) {
      esito = { status: 400, body: { code: (e as { code?: string }).code ?? 'ERR', message: (e as Error).message } }
    }
    res.writeHead(esito.status, { 'content-type': 'application/json' })
    res.end(esito.body === undefined ? undefined : JSON.stringify(esito.body))
  })
  await new Promise<void>(ok => server.listen(porta, '127.0.0.1', ok))
  const { port } = server.address() as { port: number }

  return {
    url: `http://127.0.0.1:${port}`,
    db,
    file,
    guasti,
    async ferma() {
      server.closeAllConnections()
      await new Promise(ok => server.close(ok))
      await db.close()
    },
  }
}
