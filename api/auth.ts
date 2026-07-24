import { createHash, randomUUID } from 'node:crypto'
import { database, ensureSchema } from '../server/database.js'
import {
  authenticatedUser,
  createPasswordHash,
  createSession,
  expiredSessionCookie,
  json,
  passwordMatches,
  removeSession,
  requestIsSameOrigin,
} from '../server/security.js'

const username = 'akhil'
const clientKey = (request: Request) => createHash('sha256')
  .update((request.headers.get('x-forwarded-for') ?? request.headers.get('x-real-ip') ?? 'unknown').split(',')[0].trim())
  .digest('hex')

export async function GET(request: Request) {
  try {
    await ensureSchema()
    const sql = database()
    const users = await sql`select exists(select 1 from tempo_users) as configured`
    const user = await authenticatedUser(request)
    return json({
      serverReady: true,
      configured: Boolean(users[0]?.configured),
      authenticated: Boolean(user),
      username: user?.username ?? null,
    })
  } catch {
    return json({ serverReady: false, configured: false, authenticated: false }, 503)
  }
}

export async function POST(request: Request) {
  if (!requestIsSameOrigin(request)) return json({ error: 'Invalid request origin.' }, 403)

  let body: { action?: string; username?: string; password?: string; setupKey?: string }
  try {
    body = await request.json()
  } catch {
    return json({ error: 'Invalid request.' }, 400)
  }

  try {
    await ensureSchema()
    const sql = database()

    if (body.action === 'setup') {
      const setupSecret = process.env.TEMPO_SETUP_SECRET
      if (!setupSecret || body.setupKey !== setupSecret) return json({ error: 'The setup key is incorrect.' }, 403)
      if (body.username?.trim().toLowerCase() !== username) return json({ error: 'The username must be akhil.' }, 400)
      if (!body.password || body.password.length < 8 || body.password.length > 200) {
        return json({ error: 'Use a password between 8 and 200 characters.' }, 400)
      }
      const existing = await sql`select exists(select 1 from tempo_users) as configured`
      if (existing[0]?.configured) return json({ error: 'The private account is already configured.' }, 409)

      const credentials = await createPasswordHash(body.password)
      const userId = randomUUID()
      await sql`
        insert into tempo_users (id, username, password_salt, password_hash)
        values (${userId}, ${username}, ${credentials.salt}, ${credentials.hash})
      `
      const cookie = await createSession(userId, request)
      return json(
        { serverReady: true, configured: true, authenticated: true, username },
        201,
        { 'Set-Cookie': cookie },
      )
    }

    if (body.action === 'login') {
      if (body.username?.trim().toLowerCase() !== username || !body.password) {
        return json({ error: 'The username or password is incorrect.' }, 401)
      }
      const key = clientKey(request)
      const attempts = await sql`
        select attempts
        from tempo_login_attempts
        where client_key = ${key}
          and window_started_at > now() - interval '15 minutes'
      `
      if (Number(attempts[0]?.attempts ?? 0) >= 10) {
        return json({ error: 'Too many attempts. Try again in 15 minutes.' }, 429)
      }
      const rows = await sql`
        select id, password_salt, password_hash
        from tempo_users
        where username = ${username}
        limit 1
      `
      const account = rows[0] as { id: string; password_salt: string; password_hash: string } | undefined
      if (!account || !(await passwordMatches(body.password, account.password_salt, account.password_hash))) {
        await sql`
          insert into tempo_login_attempts (client_key, attempts, window_started_at)
          values (${key}, 1, now())
          on conflict (client_key)
          do update set
            attempts = case
              when tempo_login_attempts.window_started_at <= now() - interval '15 minutes' then 1
              else tempo_login_attempts.attempts + 1
            end,
            window_started_at = case
              when tempo_login_attempts.window_started_at <= now() - interval '15 minutes' then now()
              else tempo_login_attempts.window_started_at
            end
        `
        return json({ error: 'The username or password is incorrect.' }, 401)
      }
      await sql`delete from tempo_login_attempts where client_key = ${key}`
      const cookie = await createSession(account.id, request)
      return json(
        { serverReady: true, configured: true, authenticated: true, username },
        200,
        { 'Set-Cookie': cookie },
      )
    }

    if (body.action === 'change-password') {
      const user = await authenticatedUser(request)
      if (!user) return json({ error: 'Sign in again to change the password.' }, 401)
      if (!body.password || body.password.length < 8 || body.password.length > 200) {
        return json({ error: 'Use a password between 8 and 200 characters.' }, 400)
      }
      const credentials = await createPasswordHash(body.password)
      await sql`
        update tempo_users
        set password_salt = ${credentials.salt},
            password_hash = ${credentials.hash},
            updated_at = now()
        where id = ${user.id}
      `
      await sql`delete from tempo_sessions where user_id = ${user.id}`
      const cookie = await createSession(user.id, request)
      return json(
        { serverReady: true, configured: true, authenticated: true, username },
        200,
        { 'Set-Cookie': cookie },
      )
    }

    if (body.action === 'logout') {
      await removeSession(request)
      return json(
        { serverReady: true, configured: true, authenticated: false },
        200,
        { 'Set-Cookie': expiredSessionCookie(request) },
      )
    }

    return json({ error: 'Unsupported action.' }, 400)
  } catch {
    return json({ error: 'The cloud service is temporarily unavailable.' }, 503)
  }
}
