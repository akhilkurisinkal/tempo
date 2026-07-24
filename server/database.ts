import { neon } from '@neondatabase/serverless'

let schemaPromise: Promise<void> | undefined

export function database() {
  const connectionString = process.env.DATABASE_URL
  if (!connectionString) throw new Error('DATABASE_URL is not configured')
  return neon(connectionString)
}

export function ensureSchema() {
  if (schemaPromise) return schemaPromise
  const sql = database()
  schemaPromise = (async () => {
    await sql`
      create table if not exists tempo_users (
        id text primary key,
        username text not null unique,
        password_salt text not null,
        password_hash text not null,
        created_at timestamptz not null default now(),
        updated_at timestamptz not null default now()
      )
    `
    await sql`
      create table if not exists tempo_sessions (
        token_hash text primary key,
        user_id text not null references tempo_users(id) on delete cascade,
        expires_at timestamptz not null,
        created_at timestamptz not null default now()
      )
    `
    await sql`
      create table if not exists tempo_records (
        user_id text not null references tempo_users(id) on delete cascade,
        table_name text not null,
        record_id text not null,
        payload jsonb,
        updated_at timestamptz not null,
        deleted boolean not null default false,
        primary key (user_id, table_name, record_id),
        constraint tempo_records_table check (table_name in ('shift_blocks', 'daily_schedules'))
      )
    `
    await sql`
      create table if not exists tempo_login_attempts (
        client_key text primary key,
        attempts integer not null,
        window_started_at timestamptz not null
      )
    `
    await sql`
      create index if not exists tempo_records_updated
      on tempo_records (user_id, updated_at)
    `
  })().catch((error) => {
    schemaPromise = undefined
    throw error
  })
  return schemaPromise
}
