create table public.web_push_release_announcements (
  version text primary key check (version ~ '^[A-Fa-f0-9]{7,64}$'),
  device_count integer not null check (device_count >= 0),
  delivered_count integer not null check (delivered_count >= 0),
  failed_count integer not null check (failed_count >= 0),
  created_at timestamptz not null default now()
);

alter table public.web_push_release_announcements enable row level security;
revoke all on public.web_push_release_announcements from anon, authenticated;
grant select, insert on public.web_push_release_announcements to service_role;
