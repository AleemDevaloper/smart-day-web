create table public.smartday_data (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 2000000),
  updated_at timestamptz not null default now()
);

create function public.set_smartday_data_updated_at()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger smartday_data_set_updated_at
before update on public.smartday_data
for each row execute function public.set_smartday_data_updated_at();

alter table public.smartday_data enable row level security;
revoke all on public.smartday_data from anon;
grant select, insert, update, delete on public.smartday_data to authenticated;

create policy "Users manage their own Smart Day data"
on public.smartday_data
for all
to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

create table public.web_push_devices (
  device_token_hash text primary key check (device_token_hash ~ '^[a-f0-9]{64}$'),
  endpoint text not null,
  p256dh text not null,
  auth_token text not null,
  last_seen_at timestamptz not null default now()
);

create table public.web_push_schedules (
  id uuid primary key default gen_random_uuid(),
  device_token_hash text not null references public.web_push_devices (device_token_hash) on delete cascade,
  event_key text not null check (event_key ~ '^[A-Za-z0-9:_-]{1,180}$'),
  title text not null check (char_length(title) <= 120),
  body text not null default '' check (char_length(body) <= 240),
  scheduled_at timestamptz not null,
  repeat_daily boolean not null default false,
  time_zone text,
  scheduled_time text,
  attempts smallint not null default 0,
  sent_at timestamptz,
  failed_at timestamptz,
  last_error text,
  locked_until timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (device_token_hash, event_key),
  check (
    not repeat_daily or (
      time_zone is not null
      and scheduled_time is not null
      and scheduled_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
    )
  )
);

create index web_push_schedules_due_idx
on public.web_push_schedules (scheduled_at)
where sent_at is null and failed_at is null;

alter table public.web_push_devices enable row level security;
alter table public.web_push_schedules enable row level security;
revoke all on public.web_push_devices, public.web_push_schedules from anon, authenticated;
grant all on public.web_push_devices, public.web_push_schedules to service_role;

create table public.assistant_rate_limits (
  user_id uuid primary key references auth.users (id) on delete cascade,
  window_started_at timestamptz not null,
  request_count integer not null check (request_count > 0)
);

alter table public.assistant_rate_limits enable row level security;
revoke all on public.assistant_rate_limits from anon, authenticated;
grant all on public.assistant_rate_limits to service_role;

create function public.consume_assistant_rate_limit(p_user_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  current_count integer;
begin
  insert into public.assistant_rate_limits (user_id, window_started_at, request_count)
  values (p_user_id, now(), 1)
  on conflict (user_id) do update
  set
    window_started_at = case
      when public.assistant_rate_limits.window_started_at <= now() - interval '1 minute' then now()
      else public.assistant_rate_limits.window_started_at
    end,
    request_count = case
      when public.assistant_rate_limits.window_started_at <= now() - interval '1 minute' then 1
      else public.assistant_rate_limits.request_count + 1
    end
  returning request_count into current_count;

  return current_count <= 10;
end;
$$;

revoke all on function public.consume_assistant_rate_limit(uuid) from public, anon, authenticated;
grant execute on function public.consume_assistant_rate_limit(uuid) to service_role;
