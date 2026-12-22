/** Compila e avvia il sito vero (next build + next start) collegato al Supabase finto. */
import { spawn, spawnSync } from 'node:child_process'
import path from 'node:path'
import { avviaFintoSupabase, CHIAVE_PUBBLICA, CHIAVE_SERVER, EMAIL_ADMIN, tokenPer } from './finto-supabase'

const RADICE = path.join(__dirname, '../..')
const NEXT = path.join(RADICE, 'node_modules/next/dist/bin/next')
const PORTA_SITO = 3987
const PORTA_SUPABASE = 3988

export async function avviaSito() {
  const supabase = await avviaFintoSupabase(PORTA_SUPABASE)
  const env = {
    ...process.env,
    NODE_ENV: 'production' as const,
    NEXT_PUBLIC_SUPABASE_URL: supabase.url,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: CHIAVE_PUBBLICA,
    SUPABASE_SERVICE_ROLE_KEY: CHIAVE_SERVER,
    NEXT_PUBLIC_SUPABASE_SECRET_KEY: '',
    NEXT_TELEMETRY_DISABLED: '1',
  }
  const build = spawnSync(process.execPath, [NEXT, 'build'], { cwd: RADICE, env, encoding: 'utf8' })
  if (build.status !== 0) throw new Error(`next build non riuscito:\n${build.stdout}\n${build.stderr}`)

  const url = `http://127.0.0.1:${PORTA_SITO}`
  const next = spawn(process.execPath, [NEXT, 'start', '-H', '127.0.0.1', '-p', String(PORTA_SITO)], {
    cwd: RADICE,
    env: { ...env, NODE_OPTIONS: `--require ${path.join(__dirname, 'finto-geocoder.cjs')}` },
    stdio: process.env.LOG_SITO ? 'inherit' : 'ignore',
  })
  for (let i = 0; ; i++) {
    if (await fetch(`${url}/robots.txt`).then(r => r.ok, () => false)) break
    if (i > 100) throw new Error('Il sito di prova non si avvia')
    await new Promise(ok => setTimeout(ok, 200))
  }

  const sessione = {
    access_token: tokenPer(EMAIL_ADMIN),
    refresh_token: 'finto',
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: 4102444800,
    user: { id: '00000000-0000-4000-8000-000000000001', email: EMAIL_ADMIN },
  }
  const cookieAdmin = `site_admin=true; sb-127-auth-token=base64-${Buffer.from(JSON.stringify(sessione)).toString('base64url')}`

  return {
    url,
    supabase,
    cookieAdmin,
    async ferma() {
      next.kill()
      await supabase.ferma()
    },
  }
}
