import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { database, ensureSchema } from './database.js'

const scrypt = promisify(scryptCallback)
const cookieName = 'tempo_session'
const sessionLifetimeSeconds = 60 * 60 * 24 * 30

export async function createPasswordHash(password: string) {
  const salt = randomBytes(16).toString('hex')
  const derived = await scrypt(password, salt, 64) as Buffer
  return { salt, hash: derived.toString('hex') }
}

export async function passwordMatches(password: string, salt: string, expectedHash: string) {
  const derived = await scrypt(password, salt, 64) as Buffer
  const expected = Buffer.from(expectedHash, 'hex')
  return derived.length === expected.length && timingSafeEqual(derived, expected)
}

const digest = (value: string) => createHash('sha256').update(value).digest('hex')

export function requestIsSameOrigin(request: Request) {
  const origin = request.headers.get('origin')
  return !origin || origin === new URL(request.url).origin
}

function readCookie(request: Request, name: string) {
  const cookies = request.headers.get('cookie') ?? ''
  for (const item of cookies.split(';')) {
    const [key, ...parts] = item.trim().split('=')
    if (key === name) return decodeURIComponent(parts.join('='))
  }
  return ''
}

export async function authenticatedUser(request: Request) {
  await ensureSchema()
  const token = readCookie(request, cookieName)
  if (!token) return null
  const sql = database()
  const rows = await sql`
    select u.id, u.username
    from tempo_sessions s
    join tempo_users u on u.id = s.user_id
    where s.token_hash = ${digest(token)}
      and s.expires_at > now()
    limit 1
  `
  return rows[0] as { id: string; username: string } | undefined ?? null
}

export async function createSession(userId: string, request: Request) {
  await ensureSchema()
  const token = randomBytes(32).toString('base64url')
  const sql = database()
  await sql`
    insert into tempo_sessions (token_hash, user_id, expires_at)
    values (${digest(token)}, ${userId}, now() + interval '30 days')
  `
  const secure = new URL(request.url).protocol === 'https:' ? 'Secure; ' : ''
  return `${cookieName}=${encodeURIComponent(token)}; Path=/; HttpOnly; ${secure}SameSite=Lax; Max-Age=${sessionLifetimeSeconds}`
}

export async function removeSession(request: Request) {
  await ensureSchema()
  const token = readCookie(request, cookieName)
  if (!token) return
  const sql = database()
  await sql`delete from tempo_sessions where token_hash = ${digest(token)}`
}

export function expiredSessionCookie(request: Request) {
  const secure = new URL(request.url).protocol === 'https:' ? 'Secure; ' : ''
  return `${cookieName}=; Path=/; HttpOnly; ${secure}SameSite=Lax; Max-Age=0`
}

export function json(data: unknown, status = 200, headers?: HeadersInit) {
  return Response.json(data, {
    status,
    headers: { 'Cache-Control': 'no-store', ...headers },
  })
}
