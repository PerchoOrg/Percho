-- Photos and videos in messages (phase1174). Owner, 2026-12-22: 「对话框打开应该
-- 有个加号啥的 可以发送照片视频 picks等等等」, then 「做」 on
-- /demos/client-chat-v2 and 「接着做」.
--
-- message-media   a private bucket: what a buyer or an agent sends from their
--                 library. Nothing reads it but the server, which hands a
--                 signed address to the two people of the thread the message
--                 is in. Each file lies under `u/<the sender's user id>/`.
--                 50 MB a file: a photo as the picker hands it over, a video
--                 of a minute at 720p.
-- agent_messages.media   what a message carries, in the order chosen:
--                 [{ "path", "kind": "photo" | "video", "w", "h", "s" }] —
--                 `s` a video's length in seconds. Six at most (the route's
--                 rule). A row is never taken out of it: a person's upload is
--                 theirs to delete, and only an account's deletion does.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'message-media',
  'message-media',
  false,
  52428800,
  array['image/jpeg', 'image/png', 'video/mp4', 'video/quicktime']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

alter table public.agent_messages
  add column media jsonb not null default '[]'::jsonb;

-- Who may see a file is asked by its path: the message that carries it.
create index agent_messages_media_idx
  on public.agent_messages using gin (media jsonb_path_ops);
