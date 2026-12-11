alter table public.chat_messages
  drop constraint chat_messages_body_check,
  add column attachment_path text,
  add column attachment_name text,
  add column attachment_type text,
  add column attachment_size bigint,
  add constraint chat_messages_body_check
    check (char_length(btrim(body)) <= 4000 and (char_length(btrim(body)) > 0 or attachment_path is not null)),
  add constraint chat_messages_attachment_metadata_check
    check (
      (attachment_path is null and attachment_name is null and attachment_type is null and attachment_size is null)
      or (
        attachment_path is not null
        and attachment_name is not null
        and attachment_type is not null
        and attachment_size between 1 and 26214400
        and attachment_path like request_id::text || '/' || sender_id::text || '/%'
      )
    );

alter table public.web_push_devices
  add column user_id uuid references auth.users (id) on delete cascade;

create index web_push_devices_user_idx on public.web_push_devices (user_id);

insert into storage.buckets (id, name, public, file_size_limit)
values ('chat-attachments', 'chat-attachments', false, 26214400)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit;

create policy "Accepted chat members can read attachments"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'chat-attachments'
  and exists (
    select 1
    from public.chat_requests as requests
    where requests.id::text = (storage.foldername(name))[1]
      and requests.status = 'accepted'
      and (select auth.uid()) in (requests.sender_id, requests.recipient_id)
  )
);

create policy "Accepted chat members can upload their own attachments"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'chat-attachments'
  and (storage.foldername(name))[2] = (select auth.uid())::text
  and exists (
    select 1
    from public.chat_requests as requests
    where requests.id::text = (storage.foldername(name))[1]
      and requests.status = 'accepted'
      and (select auth.uid()) in (requests.sender_id, requests.recipient_id)
  )
);

create policy "Users can remove their own chat attachments"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'chat-attachments'
  and (storage.foldername(name))[2] = (select auth.uid())::text
);
