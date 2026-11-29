-- ─── The agent's two voice recordings travel as files ───
--
-- phase440 sent them inside a JSON body as base64; on dev client 1.1.2 (23)
-- the app restarted between the last recording and the request, and the
-- server never heard of it (owner 2026-11-29: 「声音已经录了 录完之后它重启动了
-- app然后我没法看到状态」). The phone now uploads each WAV to a signed URL in
-- `agent-uploads` under `voice/<agentId>/`, natively, and names the two paths;
-- the server reads them, hands them to Gemini and deletes them — Percho still
-- keeps no recording.
update storage.buckets
   set allowed_mime_types = array[
     'image/jpeg', 'image/png', 'image/heic', 'image/webp',
     'audio/wav', 'audio/x-wav', 'audio/wave'
   ]
 where id = 'agent-uploads';
