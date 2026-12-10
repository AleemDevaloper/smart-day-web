create table public.public_profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 70),
  about text not null default '' check (char_length(about) <= 240),
  avatar_preset text not null default 'sparkle'
    check (avatar_preset in ('sun', 'leaf', 'moon', 'sparkle', 'mountain', 'flower')),
  avatar_path text,
  updated_at timestamptz not null default now(),
  check (avatar_path is null or avatar_path like user_id::text || '/%')
);

alter table public.public_profiles enable row level security;
revoke all on public.public_profiles from anon;
grant select, insert, update on public.public_profiles to authenticated;

create policy "Signed-in users can find profiles"
on public.public_profiles
for select
to authenticated
using (true);

create policy "Users create their own profile"
on public.public_profiles
for insert
to authenticated
with check ((select auth.uid()) = user_id);

create policy "Users update their own profile"
on public.public_profiles
for update
to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

create function public.create_public_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  profile_name text;
begin
  profile_name := nullif(btrim(new.raw_user_meta_data ->> 'name'), '');
  if profile_name is null then
    profile_name := nullif(split_part(coalesce(new.email, ''), '@', 1), '');
  end if;

  insert into public.public_profiles (user_id, display_name)
  values (new.id, left(coalesce(profile_name, 'Smart Day user'), 70))
  on conflict (user_id) do nothing;
  return new;
end;
$$;

revoke all on function public.create_public_profile_for_new_user() from public, anon, authenticated;

create trigger create_public_profile_after_signup
after insert on auth.users
for each row execute function public.create_public_profile_for_new_user();

insert into public.public_profiles (user_id, display_name, about)
select
  users.id,
  left(coalesce(
    nullif(btrim(users.raw_user_meta_data ->> 'name'), ''),
    nullif(split_part(coalesce(users.email, ''), '@', 1), ''),
    'Smart Day user'
  ), 70),
  ''
from auth.users as users
on conflict (user_id) do nothing;

create table public.chat_requests (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references auth.users (id) on delete cascade,
  recipient_id uuid not null references auth.users (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'rejected')),
  created_at timestamptz not null default now(),
  check (sender_id <> recipient_id)
);

create unique index chat_requests_one_pending_per_pair
on public.chat_requests (least(sender_id, recipient_id), greatest(sender_id, recipient_id))
where status = 'pending';

create unique index chat_requests_one_accepted_per_pair
on public.chat_requests (least(sender_id, recipient_id), greatest(sender_id, recipient_id))
where status = 'accepted';

create index chat_requests_sender_status_idx on public.chat_requests (sender_id, status, created_at desc);
create index chat_requests_recipient_status_idx on public.chat_requests (recipient_id, status, created_at desc);

alter table public.chat_requests enable row level security;
revoke all on public.chat_requests from anon;
grant select, insert, update on public.chat_requests to authenticated;

create policy "Users can view their own chat requests"
on public.chat_requests
for select
to authenticated
using ((select auth.uid()) in (sender_id, recipient_id));

create policy "Users can send chat requests"
on public.chat_requests
for insert
to authenticated
with check ((select auth.uid()) = sender_id and status = 'pending');

create policy "Recipients can respond to pending chat requests"
on public.chat_requests
for update
to authenticated
using ((select auth.uid()) = recipient_id and status = 'pending')
with check ((select auth.uid()) = recipient_id and status in ('accepted', 'rejected'));

create function public.protect_chat_request_changes()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if new.sender_id <> old.sender_id or new.recipient_id <> old.recipient_id then
    raise exception 'Chat request participants cannot be changed.';
  end if;
  if old.status <> 'pending' or new.status not in ('accepted', 'rejected') then
    raise exception 'Only pending chat requests can be accepted or rejected.';
  end if;
  return new;
end;
$$;

create trigger protect_chat_request_updates
before update on public.chat_requests
for each row execute function public.protect_chat_request_changes();

create table public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.chat_requests (id) on delete cascade,
  sender_id uuid not null references auth.users (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 4000),
  created_at timestamptz not null default now()
);

create index chat_messages_request_created_idx on public.chat_messages (request_id, created_at);

alter table public.chat_messages enable row level security;
revoke all on public.chat_messages from anon;
grant select, insert on public.chat_messages to authenticated;

create policy "Conversation members can read accepted chat messages"
on public.chat_messages
for select
to authenticated
using (
  exists (
    select 1
    from public.chat_requests as requests
    where requests.id = request_id
      and requests.status = 'accepted'
      and (select auth.uid()) in (requests.sender_id, requests.recipient_id)
  )
);

create policy "Conversation members can send accepted chat messages"
on public.chat_messages
for insert
to authenticated
with check (
  (select auth.uid()) = sender_id
  and exists (
    select 1
    from public.chat_requests as requests
    where requests.id = request_id
      and requests.status = 'accepted'
      and (select auth.uid()) in (requests.sender_id, requests.recipient_id)
  )
);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'profile-avatars',
  'profile-avatars',
  false,
  2097152,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create policy "Signed-in users can view profile avatars"
on storage.objects
for select
to authenticated
using (bucket_id = 'profile-avatars');

create policy "Users upload their own profile avatar"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'profile-avatars'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

create policy "Users update their own profile avatar"
on storage.objects
for update
to authenticated
using (
  bucket_id = 'profile-avatars'
  and (storage.foldername(name))[1] = (select auth.uid())::text
)
with check (
  bucket_id = 'profile-avatars'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

create policy "Users remove their own profile avatar"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'profile-avatars'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);
