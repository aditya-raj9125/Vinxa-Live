-- Vinxa Live · initial schema · Postgres (Supabase)
-- Conventions: uuid PKs, timestamptz, text+CHECK instead of enums (easy to evolve), RLS on every table,
-- times in ms relative to recording start. Review before running; run via `supabase db push` or the SQL editor.

create extension if not exists pg_trgm;

-- ───────── helpers ─────────
create or replace function public.set_updated_at() returns trigger
language plpgsql as $$ begin new.updated_at = now(); return new; end $$;

-- ───────── profiles ─────────
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '',
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger trg_profiles_updated before update on public.profiles for each row execute function public.set_updated_at();

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name, avatar_url)
  values (new.id,
          coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', split_part(new.email,'@',1), ''),
          new.raw_user_meta_data->>'avatar_url')
  on conflict (id) do nothing;
  insert into public.user_settings (user_id) values (new.id) on conflict do nothing;
  return new;
end $$;

-- ───────── user_settings ─────────
create table public.user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  language text not null default 'en-IN' check (language in ('en-IN','en-US','en-GB','multi')),
  keyterms text[] not null default '{}' check (cardinality(keyterms) <= 50),
  quick_start boolean not null default false,          -- hotkey path: still shows countdown + indicator
  quick_start_acknowledged_at timestamptz,
  theme text not null default 'system' check (theme in ('system','dark','light')),
  webhook_url text check (webhook_url is null or webhook_url ~ '^https://'),
  webhook_secret text,                                  -- server-generated; never returned to client after creation
  updated_at timestamptz not null default now()
);
create trigger trg_settings_updated before update on public.user_settings for each row execute function public.set_updated_at();

create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- ───────── meetings ─────────
create table public.meetings (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null default 'Untitled meeting' check (char_length(title) between 1 and 200),
  title_source text not null default 'auto' check (title_source in ('auto','user','ai')),
  platform text not null default 'other' check (platform in ('google_meet','zoom','teams','other')),
  capture_surface text not null check (capture_surface in ('extension','web_mic','web_tab')),
  room_mode boolean not null default false,             -- multiple people on one mic → diarize mic stream
  language text not null default 'en-IN',
  status text not null default 'recording'
    check (status in ('recording','paused','processing','ready','failed','deleting')),
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  duration_ms integer check (duration_ms is null or duration_ms >= 0),
  source_host text,                                     -- hostname only (e.g. meet.google.com); never full URL
  tags text[] not null default '{}' check (cardinality(tags) <= 20),
  share_token text unique,
  share_enabled boolean not null default false,
  refined boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index meetings_owner_started_idx on public.meetings (owner_id, started_at desc);
create index meetings_title_trgm_idx on public.meetings using gin (title gin_trgm_ops);
create trigger trg_meetings_updated before update on public.meetings for each row execute function public.set_updated_at();

-- ───────── speakers ─────────
create table public.speakers (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references public.meetings(id) on delete cascade,
  source text not null check (source in ('mic','tab')),
  diar_index integer not null check (diar_index >= 0),
  display_name text not null,
  color_index smallint not null default 0 check (color_index between 0 and 11),
  is_self boolean not null default false,
  unique (meeting_id, source, diar_index)
);
create index speakers_meeting_idx on public.speakers (meeting_id);

-- ───────── transcript_segments ─────────
create table public.transcript_segments (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references public.meetings(id) on delete cascade,
  speaker_id uuid references public.speakers(id) on delete set null,
  source text not null check (source in ('mic','tab')),
  pass text not null default 'live' check (pass in ('live','refined')),
  seq integer not null check (seq >= 0),                -- client monotonic per (meeting, source, pass)
  start_ms integer not null check (start_ms >= 0),
  end_ms integer not null check (end_ms >= start_ms),
  text text not null check (char_length(text) between 1 and 5000),
  confidence real check (confidence is null or (confidence >= 0 and confidence <= 1)),
  words jsonb not null default '[]'::jsonb,             -- [{w,s,e,c}] ms offsets, optional
  edited boolean not null default false,
  created_at timestamptz not null default now(),
  tsv tsvector generated always as (to_tsvector('english', text)) stored,
  unique (meeting_id, source, pass, seq)
);
create index segments_meeting_time_idx on public.transcript_segments (meeting_id, start_ms);
create index segments_tsv_idx on public.transcript_segments using gin (tsv);

-- ───────── meeting_events (audit/timeline/quality) ─────────
create table public.meeting_events (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references public.meetings(id) on delete cascade,
  type text not null check (type in ('started','paused','resumed','stopped','reconnect','stt_error','outbox_retry','audio_gap','mark','mic_echo_dropped','latency')),
  at_ms integer not null check (at_ms >= 0),
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index events_meeting_idx on public.meeting_events (meeting_id, at_ms);

-- ───────── bookmarks (mark moment) ─────────
create table public.bookmarks (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references public.meetings(id) on delete cascade,
  at_ms integer not null check (at_ms >= 0),
  note text not null default '' check (char_length(note) <= 500),
  created_at timestamptz not null default now()
);
create index bookmarks_meeting_idx on public.bookmarks (meeting_id, at_ms);

-- ───────── AI outputs ─────────
create table public.summaries (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null unique references public.meetings(id) on delete cascade,
  model text not null default '',
  overview text not null default '',
  key_points jsonb not null default '[]'::jsonb,        -- [{text, segment_ids[]}]
  topics jsonb not null default '[]'::jsonb,            -- [{title, start_ms, end_ms}]
  chunk_summaries jsonb not null default '[]'::jsonb,   -- checkpoint for map-reduce resume
  status text not null default 'pending' check (status in ('pending','running','done','failed')),
  error text,
  generated_at timestamptz,
  tsv tsvector generated always as (to_tsvector('english', coalesce(overview,''))) stored
);
create index summaries_tsv_idx on public.summaries using gin (tsv);

create table public.decisions (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references public.meetings(id) on delete cascade,
  text text not null check (char_length(text) between 1 and 1000),
  rationale text,
  segment_ids uuid[] not null default '{}',
  confidence real check (confidence is null or (confidence >= 0 and confidence <= 1)),
  created_by text not null default 'ai' check (created_by in ('ai','user')),
  created_at timestamptz not null default now()
);
create index decisions_meeting_idx on public.decisions (meeting_id);

create table public.action_items (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references public.meetings(id) on delete cascade,
  task text not null check (char_length(task) between 1 and 1000),
  owner_name text,                                       -- only when explicitly stated; else null
  owner_speaker_id uuid references public.speakers(id) on delete set null,
  due_date date,
  due_text text,                                         -- verbatim phrase ("by Friday") when no exact date
  priority text check (priority is null or priority in ('low','medium','high')),
  status text not null default 'open' check (status in ('open','done')),
  segment_ids uuid[] not null default '{}',
  created_by text not null default 'ai' check (created_by in ('ai','user')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index actions_meeting_idx on public.action_items (meeting_id);
create trigger trg_actions_updated before update on public.action_items for each row execute function public.set_updated_at();

create table public.notes_docs (                          -- Notion-style editable doc (Tiptap JSON)
  meeting_id uuid primary key references public.meetings(id) on delete cascade,
  content jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
create trigger trg_notes_updated before update on public.notes_docs for each row execute function public.set_updated_at();

-- ───────── recordings (audio parts in Storage) ─────────
create table public.recordings (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references public.meetings(id) on delete cascade,
  source text not null check (source in ('mic','tab')),
  part integer not null check (part >= 1),
  start_ms integer not null default 0 check (start_ms >= 0),  -- offset of this part on the meeting timeline
  duration_ms integer check (duration_ms is null or duration_ms >= 0),
  storage_path text not null,                           -- {owner_id}/{meeting_id}/{source}-{part:04d}.webm
  bytes integer check (bytes is null or bytes >= 0),
  mime_type text not null default 'audio/webm;codecs=opus',
  created_at timestamptz not null default now(),
  unique (meeting_id, source, part)
);

-- ───────── consent ─────────
create table public.consent_records (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references public.meetings(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  consent_version text not null,
  method text not null check (method in ('modal','hotkey_countdown')),
  announce_copied boolean not null default false,
  user_agent text,
  accepted_at timestamptz not null default now()
);
create index consent_meeting_idx on public.consent_records (meeting_id);

-- ───────── jobs (idempotent post-processing status) ─────────
create table public.jobs (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references public.meetings(id) on delete cascade,
  kind text not null check (kind in ('refine','summarize','title')),
  status text not null default 'queued' check (status in ('queued','running','done','failed','skipped')),
  attempts integer not null default 0,
  last_error text,
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz not null default now(),
  unique (meeting_id, kind)
);

-- ───────── deletion receipts (no content, no FK) ─────────
create table public.deletion_receipts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid(),
  meeting_id uuid not null,
  deleted_at timestamptz not null default now(),
  storage_objects_deleted integer not null default 0,
  rows_deleted jsonb not null default '{}'::jsonb
);

-- ───────── client error log (free Sentry-lite) ─────────
create table public.client_errors (
  id uuid primary key default gen_random_uuid(),
  user_id uuid default auth.uid(),
  area text not null check (char_length(area) <= 60),
  code text,
  message text not null check (char_length(message) <= 500),
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- ═════════ ROW LEVEL SECURITY ═════════
alter table public.profiles enable row level security;
alter table public.user_settings enable row level security;
alter table public.meetings enable row level security;
alter table public.speakers enable row level security;
alter table public.transcript_segments enable row level security;
alter table public.meeting_events enable row level security;
alter table public.bookmarks enable row level security;
alter table public.summaries enable row level security;
alter table public.decisions enable row level security;
alter table public.action_items enable row level security;
alter table public.notes_docs enable row level security;
alter table public.recordings enable row level security;
alter table public.consent_records enable row level security;
alter table public.jobs enable row level security;
alter table public.deletion_receipts enable row level security;
alter table public.client_errors enable row level security;

create policy profiles_rw on public.profiles for all to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy settings_rw on public.user_settings for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy meetings_rw on public.meetings for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

-- child tables: owner of parent meeting
do $$
declare t text;
begin
  foreach t in array array['speakers','transcript_segments','meeting_events','bookmarks','summaries','decisions',
                           'action_items','notes_docs','recordings','consent_records','jobs']
  loop
    execute format($f$create policy %I on public.%I for all to authenticated
      using (exists (select 1 from public.meetings m where m.id = %I.meeting_id and m.owner_id = (select auth.uid())))
      with check (exists (select 1 from public.meetings m where m.id = %I.meeting_id and m.owner_id = (select auth.uid())))$f$,
      t || '_owner', t, t, t);
  end loop;
end $$;

create policy receipts_select on public.deletion_receipts for select to authenticated using (owner_id = (select auth.uid()));
create policy receipts_insert on public.deletion_receipts for insert to authenticated with check (owner_id = (select auth.uid()));
create policy client_errors_insert on public.client_errors for insert to authenticated with check (user_id = (select auth.uid()));

-- ═════════ RPCs ═════════
-- Create a meeting + consent + "You" speaker atomically.
create or replace function public.create_meeting(
  p_title text, p_surface text, p_platform text, p_language text, p_room_mode boolean,
  p_source_host text, p_consent_version text, p_consent_method text, p_announce_copied boolean, p_user_agent text
) returns public.meetings
language plpgsql security invoker set search_path = public as $$
declare m public.meetings; self_name text;
begin
  if auth.uid() is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  insert into meetings (title, title_source, capture_surface, platform, language, room_mode, source_host)
  values (coalesce(nullif(trim(p_title),''), 'Untitled meeting'),
          case when nullif(trim(p_title),'') is null then 'auto' else 'user' end,
          p_surface, p_platform, p_language, p_room_mode, p_source_host)
  returning * into m;
  select coalesce(nullif(display_name,''), 'You') into self_name from profiles where id = auth.uid();
  insert into speakers (meeting_id, source, diar_index, display_name, color_index, is_self)
  values (m.id, 'mic', 0, 'You', 0, true);
  insert into consent_records (meeting_id, consent_version, method, announce_copied, user_agent)
  values (m.id, p_consent_version, p_consent_method, p_announce_copied, left(p_user_agent, 300));
  insert into meeting_events (meeting_id, type, at_ms) values (m.id, 'started', 0);
  return m;
end $$;

-- Get-or-create a speaker for a diarized index (idempotent).
create or replace function public.ensure_speaker(p_meeting_id uuid, p_source text, p_diar_index integer)
returns public.speakers language plpgsql security invoker set search_path = public as $$
declare s public.speakers; n integer;
begin
  select * into s from speakers where meeting_id = p_meeting_id and source = p_source and diar_index = p_diar_index;
  if found then return s; end if;
  select count(*) into n from speakers where meeting_id = p_meeting_id;
  insert into speakers (meeting_id, source, diar_index, display_name, color_index)
  values (p_meeting_id, p_source, p_diar_index, 'Speaker ' || (n + 1), (n % 12))
  on conflict (meeting_id, source, diar_index) do nothing
  returning * into s;
  if s.id is null then select * into s from speakers where meeting_id = p_meeting_id and source = p_source and diar_index = p_diar_index; end if;
  return s;
end $$;

-- Atomic swap live → refined transcript.
create or replace function public.apply_refinement(p_meeting_id uuid, p_segments jsonb)
returns integer language plpgsql security invoker set search_path = public as $$
declare n integer;
begin
  if not exists (select 1 from meetings where id = p_meeting_id and owner_id = auth.uid()) then
    raise exception 'meeting_not_found' using errcode = 'P0002';
  end if;
  if jsonb_typeof(p_segments) <> 'array' or jsonb_array_length(p_segments) = 0 then
    raise exception 'empty_refinement' using errcode = '22023';
  end if;
  delete from transcript_segments where meeting_id = p_meeting_id and pass = 'live';
  delete from transcript_segments where meeting_id = p_meeting_id and pass = 'refined';
  insert into transcript_segments (meeting_id, speaker_id, source, pass, seq, start_ms, end_ms, text, confidence, words)
  select p_meeting_id, nullif(e->>'speaker_id','')::uuid, e->>'source', 'refined', (e->>'seq')::int,
         (e->>'start_ms')::int, (e->>'end_ms')::int, e->>'text', nullif(e->>'confidence','')::real, coalesce(e->'words','[]'::jsonb)
  from jsonb_array_elements(p_segments) e;
  get diagnostics n = row_count;
  update meetings set refined = true where id = p_meeting_id;
  return n;
end $$;

-- Full-text search across transcript + titles + summaries (RLS applies: security invoker).
create or replace function public.search_notes(q text, max_results integer default 30)
returns table (meeting_id uuid, meeting_title text, segment_id uuid, speaker_name text, start_ms integer, snippet text, rank real)
language sql stable security invoker set search_path = public as $$
  with query as (select websearch_to_tsquery('english', q) as tsq)
  select s.meeting_id, m.title, s.id, sp.display_name, s.start_ms,
         ts_headline('english', s.text, (select tsq from query), 'StartSel=<mark>,StopSel=</mark>,MaxWords=28,MinWords=10'),
         ts_rank(s.tsv, (select tsq from query))
  from transcript_segments s
  join meetings m on m.id = s.meeting_id
  left join speakers sp on sp.id = s.speaker_id
  where s.tsv @@ (select tsq from query)
  order by 7 desc, m.started_at desc
  limit greatest(1, least(max_results, 100));
$$;

-- Permanent deletion of DB rows + receipt. Storage objects are removed by the API route BEFORE calling this (see docs/03 §4).
create or replace function public.delete_meeting_rows(p_meeting_id uuid, p_storage_objects_deleted integer)
returns jsonb language plpgsql security invoker set search_path = public as $$
declare counts jsonb;
begin
  if not exists (select 1 from meetings where id = p_meeting_id and owner_id = auth.uid()) then
    raise exception 'meeting_not_found' using errcode = 'P0002';
  end if;
  select jsonb_build_object(
    'transcript_segments', (select count(*) from transcript_segments where meeting_id = p_meeting_id),
    'speakers', (select count(*) from speakers where meeting_id = p_meeting_id),
    'summaries', (select count(*) from summaries where meeting_id = p_meeting_id),
    'decisions', (select count(*) from decisions where meeting_id = p_meeting_id),
    'action_items', (select count(*) from action_items where meeting_id = p_meeting_id),
    'recordings', (select count(*) from recordings where meeting_id = p_meeting_id),
    'consent_records', (select count(*) from consent_records where meeting_id = p_meeting_id)
  ) into counts;
  delete from meetings where id = p_meeting_id and owner_id = auth.uid();   -- cascades to every child table
  insert into deletion_receipts (owner_id, meeting_id, storage_objects_deleted, rows_deleted)
  values (auth.uid(), p_meeting_id, p_storage_objects_deleted, counts);
  return counts;
end $$;

-- Public read-only share (anon allowed). Returns null when disabled/unknown.
create or replace function public.get_shared_meeting(p_token text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare m public.meetings; result jsonb;
begin
  select * into m from meetings where share_token = p_token and share_enabled = true;
  if not found then return null; end if;
  select jsonb_build_object(
    'meeting', jsonb_build_object('id', m.id, 'title', m.title, 'started_at', m.started_at, 'duration_ms', m.duration_ms, 'platform', m.platform),
    'summary', (select to_jsonb(s) - 'chunk_summaries' - 'tsv' from summaries s where s.meeting_id = m.id),
    'decisions', coalesce((select jsonb_agg(to_jsonb(d) order by d.created_at) from decisions d where d.meeting_id = m.id), '[]'::jsonb),
    'action_items', coalesce((select jsonb_agg(to_jsonb(a) order by a.created_at) from action_items a where a.meeting_id = m.id), '[]'::jsonb),
    'speakers', coalesce((select jsonb_agg(jsonb_build_object('id', sp.id, 'display_name', sp.display_name, 'color_index', sp.color_index)) from speakers sp where sp.meeting_id = m.id), '[]'::jsonb),
    'transcript', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'speaker_id', t.speaker_id, 'start_ms', t.start_ms, 'end_ms', t.end_ms, 'text', t.text) order by t.start_ms)
                            from transcript_segments t where t.meeting_id = m.id and t.pass = (case when m.refined then 'refined' else 'live' end)), '[]'::jsonb)
  ) into result;
  return result;
end $$;
revoke all on function public.get_shared_meeting(text) from public;
grant execute on function public.get_shared_meeting(text) to anon, authenticated;

-- ═════════ STORAGE ═════════
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('recordings', 'recordings', false, 50 * 1024 * 1024, array['audio/webm','audio/ogg','audio/mp4'])
on conflict (id) do nothing;

create policy "recordings owner rw" on storage.objects for all to authenticated
  using (bucket_id = 'recordings' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'recordings' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ═════════ REALTIME ═════════
alter publication supabase_realtime add table public.transcript_segments;
alter publication supabase_realtime add table public.meetings;
alter publication supabase_realtime add table public.meeting_events;
