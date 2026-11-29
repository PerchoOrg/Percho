-- ─── A Spotlight's options, the agent's voice, and which cut is whose ───
--
-- Owner 2026-11-29 (`/demos/spotlight-screens-v6`, 「按这个做到app里」):
-- the agent's name and photo ride on the video as a watermark, the end card is
-- the agent's card, and the narration can be in the agent's own voice — the
-- agent records a sample once and Percho generates every line from it
-- (「一句一句自己念不好 agent提供声音 我们帮他自动生成」).

-- Per Spotlight: the name on the video (on by default — it is why an agent
-- shares it) and whose voice narrates it.
alter table public.agent_films
  add column if not exists show_name boolean not null default true,
  add column if not exists narration text not null default 'percho'
    check (narration in ('percho', 'agent'));

-- Per agent: the replicated voice (Gemini voice replication, `voices.create`
-- with the agent's sample and spoken consent). The id names a voice profile
-- stored in Percho's Gemini project; null until the agent has recorded one.
alter table public.agents
  add column if not exists voice_id text,
  add column if not exists voice_created_at timestamptz;

-- Which Spotlight a cut was made for. Null for Percho's own films. The render
-- worker reads it to draw the agent's watermark and end card, and a
-- Spotlight's page shows the cut it names.
alter table public.tour_assemblies
  add column if not exists agent_film_id uuid references public.agent_films(id) on delete set null;

create index if not exists tour_assemblies_agent_film_idx
  on public.tour_assemblies (agent_film_id) where agent_film_id is not null;

comment on column public.agent_films.show_name is
  'The agent''s photo, name and brokerage drawn on the video (watermark) and its end card.';
comment on column public.agent_films.narration is
  '''percho'': the house voice. ''agent'': the agent''s replicated voice (agents.voice_id).';
comment on column public.agents.voice_id is
  'Gemini replicated voice profile id (voice_…), from the agent''s recorded sample and consent.';
