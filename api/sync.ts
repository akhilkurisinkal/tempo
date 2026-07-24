import { database, ensureSchema } from '../server/database.js'
import { authenticatedUser, json, requestIsSameOrigin } from '../server/security.js'

const allowedTables = new Set(['shift_blocks', 'daily_schedules'])

interface SyncOperation {
  table: string
  operation: 'upsert' | 'delete'
  record_id: string
  payload: Record<string, unknown> | null
  queued_at: string
}

export async function GET(request: Request) {
  try {
    const user = await authenticatedUser(request)
    if (!user) return json({ error: 'Not signed in.' }, 401)
    const since = new URL(request.url).searchParams.get('since') ?? '1970-01-01T00:00:00.000Z'
    if (Number.isNaN(Date.parse(since))) return json({ error: 'Invalid sync cursor.' }, 400)
    const sql = database()
    const rows = await sql`
      select table_name, record_id, payload, updated_at, deleted
      from tempo_records
      where user_id = ${user.id}
        and updated_at > ${since}::timestamptz
      order by updated_at asc
    `
    const records = rows.map((row) => ({
      table: row.table_name,
      record_id: row.record_id,
      payload: row.payload,
      updated_at: new Date(row.updated_at as string).toISOString(),
      deleted: row.deleted,
    }))
    return json({ records, cursor: records.length ? records[records.length - 1].updated_at : since })
  } catch {
    return json({ error: 'The cloud service is temporarily unavailable.' }, 503)
  }
}

export async function POST(request: Request) {
  if (!requestIsSameOrigin(request)) return json({ error: 'Invalid request origin.' }, 403)
  try {
    await ensureSchema()
    const user = await authenticatedUser(request)
    if (!user) return json({ error: 'Not signed in.' }, 401)
    const body = await request.json() as { operations?: SyncOperation[] }
    const operations = body.operations
    if (!Array.isArray(operations) || operations.length > 500) return json({ error: 'Invalid sync batch.' }, 400)
    const sql = database()

    for (const item of operations) {
      if (!allowedTables.has(item.table) || !item.record_id || Number.isNaN(Date.parse(item.queued_at))) {
        return json({ error: 'Invalid sync operation.' }, 400)
      }
      const payload = item.operation === 'upsert' ? item.payload : null
      if (item.operation === 'upsert' && (!payload || payload.id !== item.record_id)) {
        return json({ error: 'Invalid record payload.' }, 400)
      }
      await sql`
        insert into tempo_records (user_id, table_name, record_id, payload, updated_at, deleted)
        values (
          ${user.id},
          ${item.table},
          ${item.record_id},
          ${payload ? JSON.stringify(payload) : null}::jsonb,
          ${item.queued_at}::timestamptz,
          ${item.operation === 'delete'}
        )
        on conflict (user_id, table_name, record_id)
        do update set
          payload = excluded.payload,
          updated_at = excluded.updated_at,
          deleted = excluded.deleted
        where tempo_records.updated_at < excluded.updated_at
      `
    }
    return json({ accepted: operations.length })
  } catch {
    return json({ error: 'The cloud service is temporarily unavailable.' }, 503)
  }
}
