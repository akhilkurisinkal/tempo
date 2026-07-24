-- Tempo: run this entire file once in Supabase Dashboard → SQL Editor.
-- The client sends its local updated_at value. The trigger below makes older
-- writes a no-op, giving the synced tables simple last-write-wins semantics.

create extension if not exists pgcrypto;

create table if not exists public.shift_blocks (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  start_date date not null,
  end_date date not null,
  shift_type text not null check (shift_type in ('UK', 'APAC', 'US')),
  office_weekdays integer[] not null default '{}',
  updated_at timestamptz not null default now(),
  constraint valid_shift_block_dates check (end_date >= start_date)
);

create table if not exists public.daily_schedules (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  date date not null,
  shift_type text not null check (shift_type in ('UK', 'APAC', 'US', 'TRANSITION', 'CALENDAR')),
  work_mode text not null check (work_mode in ('WFH', 'OFFICE', 'PERSONAL')),
  events jsonb not null default '[]'::jsonb,
  is_transition boolean not null default false,
  transition_from text check (transition_from in ('UK', 'APAC', 'US')),
  transition_to text check (transition_to in ('UK', 'APAC', 'US')),
  edited boolean not null default false,
  updated_at timestamptz not null default now(),
  unique (user_id, date)
);

alter table public.daily_schedules
  drop constraint if exists daily_schedules_shift_type_check,
  add constraint daily_schedules_shift_type_check
    check (shift_type in ('UK', 'APAC', 'US', 'TRANSITION', 'CALENDAR')),
  drop constraint if exists daily_schedules_work_mode_check,
  add constraint daily_schedules_work_mode_check
    check (work_mode in ('WFH', 'OFFICE', 'PERSONAL'));

create table if not exists public.daily_logs (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  date date not null,
  sleep jsonb not null default '{}'::jsonb,
  meals jsonb not null default
    '[{"logged":false},{"logged":false},{"logged":false},{"logged":false}]'::jsonb,
  workout jsonb not null default '{"done":false}'::jsonb,
  event_logs jsonb not null default '{}'::jsonb,
  body_weight numeric(5,2),
  energy smallint check (energy between 1 and 5),
  fatigue smallint check (fatigue between 1 and 5),
  updated_at timestamptz not null default now(),
  unique (user_id, date)
);

alter table public.daily_logs
  add column if not exists event_logs jsonb not null default '{}'::jsonb;

create table if not exists public.calendar_events (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  schedule_id uuid not null references public.daily_schedules(id) on delete cascade,
  date date not null,
  module_id text not null check (module_id in ('core', 'shifts', 'sleep', 'nutrition', 'workout')),
  type text not null check (type in ('wake', 'meal', 'gym', 'work', 'commute', 'wind_down', 'sleep', 'custom')),
  title text not null,
  start text not null check (start ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  "end" text check ("end" is null or "end" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  note text,
  day_offset smallint not null default 0 check (day_offset between 0 and 2),
  sort_order integer not null default 0,
  updated_at timestamptz not null default now()
);

create index if not exists shift_blocks_user_updated_idx
  on public.shift_blocks (user_id, updated_at);
create index if not exists daily_schedules_user_updated_idx
  on public.daily_schedules (user_id, updated_at);
create index if not exists daily_logs_user_updated_idx
  on public.daily_logs (user_id, updated_at);
create index if not exists calendar_events_user_date_idx
  on public.calendar_events (user_id, date);
create index if not exists calendar_events_user_updated_idx
  on public.calendar_events (user_id, updated_at);

create or replace function public.keep_newest_write()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.updated_at < old.updated_at then
    return old;
  end if;
  return new;
end;
$$;

drop trigger if exists shift_blocks_lww on public.shift_blocks;
create trigger shift_blocks_lww before update on public.shift_blocks
for each row execute function public.keep_newest_write();

drop trigger if exists daily_schedules_lww on public.daily_schedules;
create trigger daily_schedules_lww before update on public.daily_schedules
for each row execute function public.keep_newest_write();

drop trigger if exists daily_logs_lww on public.daily_logs;
create trigger daily_logs_lww before update on public.daily_logs
for each row execute function public.keep_newest_write();

drop trigger if exists calendar_events_lww on public.calendar_events;
create trigger calendar_events_lww before update on public.calendar_events
for each row execute function public.keep_newest_write();

alter table public.shift_blocks enable row level security;
alter table public.daily_schedules enable row level security;
alter table public.daily_logs enable row level security;
alter table public.calendar_events enable row level security;

drop policy if exists "Users own shift blocks" on public.shift_blocks;
create policy "Users own shift blocks" on public.shift_blocks
for all to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

drop policy if exists "Users own daily schedules" on public.daily_schedules;
create policy "Users own daily schedules" on public.daily_schedules
for all to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

drop policy if exists "Users own daily logs" on public.daily_logs;
create policy "Users own daily logs" on public.daily_logs
for all to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

drop policy if exists "Users own calendar events" on public.calendar_events;
create policy "Users own calendar events" on public.calendar_events
for all to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

grant select, insert, update, delete on public.shift_blocks to authenticated;
grant select, insert, update, delete on public.daily_schedules to authenticated;
grant select, insert, update, delete on public.daily_logs to authenticated;
grant select, insert, update, delete on public.calendar_events to authenticated;
