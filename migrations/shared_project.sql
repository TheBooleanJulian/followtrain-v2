-- FollowTrain schema for the shared `thebooleanjulian` Supabase project.
--
-- One project, one schema per app: FollowTrain lives in `followtrain_v2`.
-- This file is the full current schema. It replaces schema.sql,
-- supabase_security.sql and the old migrations/*.sql, which all targeted
-- `public` in FollowTrain's own project, and it folds in the WeChat/LINE columns.
--
-- Run it in the shared project's SQL editor, then add `followtrain_v2` to
-- Project Settings -> Data API -> Exposed schemas. src/supabaseClient.js
-- sets `db.schema` to match. Safe to re-run.
--
-- Cleanup of expired trains now runs inside the database with pg_cron
-- (bottom of this file). The cleanup-trains Edge Function and the hourly
-- GitHub Action that called it are gone.

create schema if not exists followtrain_v2;

-- ---------------------------------------------------------------- tables

create table if not exists followtrain_v2.trains (
  id varchar(6) primary key,
  name varchar(50) not null,
  created_at timestamptz default now(),
  locked boolean default false,
  expires_at timestamptz default now() + interval '72 hours'
);

create table if not exists followtrain_v2.participants (
  id uuid primary key default gen_random_uuid(),
  train_id varchar(6) references followtrain_v2.trains(id),
  display_name varchar(100) not null,
  instagram_username varchar(30),
  tiktok_username varchar(50),
  twitter_username varchar(50),
  linkedin_username varchar(100),
  youtube_username varchar(100),
  twitch_username varchar(50),
  facebook_username varchar(50),
  whatsapp_number varchar(15),
  telegram_username varchar(32),
  discord_id varchar(20),
  github_username varchar(39),
  wechat_username varchar(50),
  line_username varchar(50),
  bio varchar(100),
  is_host boolean default false,
  admin_token varchar(24), -- host admin access, sent as the x-admin-token header
  joined_at timestamptz default now(),
  avatar_url text
);

create table if not exists followtrain_v2.activity_log (
  id uuid primary key default gen_random_uuid(),
  train_id varchar(6) references followtrain_v2.trains(id),
  participant_id uuid references followtrain_v2.participants(id),
  action_type varchar(50) not null, -- 'join', 'leave', 'update', 'lock', 'unlock'
  action_details jsonb,
  created_at timestamptz default now()
);

create table if not exists followtrain_v2.analytics (
  id uuid primary key default gen_random_uuid(),
  train_id varchar(6) references followtrain_v2.trains(id),
  participant_id uuid references followtrain_v2.participants(id),
  metric_type varchar(50) not null, -- 'profile_view', 'social_click', 'export'
  platform varchar(20),
  created_at timestamptz default now()
);

-- Data API roles need explicit grants on a non-public schema. Row-level
-- security below is what actually limits what each role can do.
grant usage on schema followtrain_v2 to anon, authenticated, service_role;
grant all on all tables in schema followtrain_v2 to anon, authenticated, service_role;
alter default privileges in schema followtrain_v2 grant all on tables to anon, authenticated, service_role;

-- ---------------------------------------------------------------- RLS

alter table followtrain_v2.trains enable row level security;
alter table followtrain_v2.participants enable row level security;
alter table followtrain_v2.activity_log enable row level security;
alter table followtrain_v2.analytics enable row level security;

drop policy if exists "Allow read access to trains" on followtrain_v2.trains;
drop policy if exists "Allow train creation with validation" on followtrain_v2.trains;
drop policy if exists "Allow train hosts to update" on followtrain_v2.trains;
drop policy if exists "Allow train hosts to delete" on followtrain_v2.trains;
drop policy if exists "Allow reading train participants" on followtrain_v2.participants;
drop policy if exists "Allow joining trains with validation" on followtrain_v2.participants;
drop policy if exists "Allow users to update own entries" on followtrain_v2.participants;
drop policy if exists "Allow hosts to remove participants" on followtrain_v2.participants;
drop policy if exists "Allow users to delete own entries" on followtrain_v2.participants;
drop policy if exists "Allow reading activity logs" on followtrain_v2.activity_log;
drop policy if exists "Allow creating activity logs" on followtrain_v2.activity_log;
drop policy if exists "Allow reading analytics" on followtrain_v2.analytics;
drop policy if exists "Allow creating analytics" on followtrain_v2.analytics;

-- Trains: anyone can read (needed to join); creation is validated.
create policy "Allow read access to trains" on followtrain_v2.trains
  for select using (true);

create policy "Allow train creation with validation" on followtrain_v2.trains
  for insert with check (
    id is not null
    and name is not null
    and length(trim(name)) > 0
    and length(trim(name)) <= 50
    and expires_at > now()
  );

create policy "Allow train hosts to update" on followtrain_v2.trains
  for update using (
    exists (
      select 1 from followtrain_v2.participants p
      where p.train_id = followtrain_v2.trains.id
        and p.is_host = true
        and p.admin_token = current_setting('request.headers', true)::json->>'x-admin-token'
    )
  );

create policy "Allow train hosts to delete" on followtrain_v2.trains
  for delete using (
    exists (
      select 1 from followtrain_v2.participants p
      where p.train_id = followtrain_v2.trains.id
        and p.is_host = true
        and p.admin_token = current_setting('request.headers', true)::json->>'x-admin-token'
    )
  );

-- Participants
create policy "Allow reading train participants" on followtrain_v2.participants
  for select using (train_id in (select id from followtrain_v2.trains));

create policy "Allow joining trains with validation" on followtrain_v2.participants
  for insert with check (
    train_id in (select id from followtrain_v2.trains where locked = false)
    and exists (select 1 from followtrain_v2.trains where id = train_id and expires_at > now())
    and display_name is not null
    and trim(display_name) != ''
    and length(trim(display_name)) <= 100
  );

create policy "Allow users to update own entries" on followtrain_v2.participants
  for update using (
    -- the host, with the admin token
    (is_host = true and admin_token = current_setting('request.headers', true)::json->>'x-admin-token')
    or
    -- or the participant editing their own row
    (
      nullif(current_setting('request.headers', true)::json->>'x-participant-id', '') is not null
      and id::text = current_setting('request.headers', true)::json->>'x-participant-id'
    )
  );

create policy "Allow hosts to remove participants" on followtrain_v2.participants
  for delete using (
    exists (
      select 1 from followtrain_v2.participants p2
      where p2.train_id = followtrain_v2.participants.train_id
        and p2.is_host = true
        and p2.admin_token = current_setting('request.headers', true)::json->>'x-admin-token'
    )
  );

create policy "Allow users to delete own entries" on followtrain_v2.participants
  for delete using (
    nullif(current_setting('request.headers', true)::json->>'x-participant-id', '') is not null
    and id::text = current_setting('request.headers', true)::json->>'x-participant-id'
  );

-- Activity log and analytics: readable for trains that have participants,
-- inserts are application-controlled (same as before the move).
create policy "Allow reading activity logs" on followtrain_v2.activity_log
  for select using (train_id in (select train_id from followtrain_v2.participants));

create policy "Allow creating activity logs" on followtrain_v2.activity_log
  for insert with check (true);

create policy "Allow reading analytics" on followtrain_v2.analytics
  for select using (train_id in (select train_id from followtrain_v2.participants));

create policy "Allow creating analytics" on followtrain_v2.analytics
  for insert with check (true);

-- ---------------------------------------------------------------- functions

create or replace function followtrain_v2.log_activity(
  p_train_id varchar(6),
  p_participant_id uuid,
  p_action_type varchar(50),
  p_action_details jsonb default null
) returns void
language plpgsql security definer
set search_path = followtrain_v2, pg_catalog
as $$
begin
  insert into followtrain_v2.activity_log (train_id, participant_id, action_type, action_details)
  values (p_train_id, p_participant_id, p_action_type, p_action_details);
end;
$$;

create or replace function followtrain_v2.log_analytics(
  p_train_id varchar(6),
  p_participant_id uuid,
  p_metric_type varchar(50),
  p_platform varchar(20) default null
) returns void
language plpgsql security definer
set search_path = followtrain_v2, pg_catalog
as $$
begin
  insert into followtrain_v2.analytics (train_id, participant_id, metric_type, platform)
  values (p_train_id, p_participant_id, p_metric_type, p_platform);
end;
$$;

grant execute on function followtrain_v2.log_activity(varchar, uuid, varchar, jsonb) to anon, authenticated;
grant execute on function followtrain_v2.log_analytics(varchar, uuid, varchar, varchar) to anon, authenticated;

-- Deletes expired trains and everything that references them. Demo trains
-- (ids starting with DEMO) are kept, as the old Edge Function did.
create or replace function followtrain_v2.cleanup_expired_trains() returns integer
language plpgsql security definer
set search_path = followtrain_v2, pg_catalog
as $$
declare
  expired varchar(6)[];
begin
  select coalesce(array_agg(id), '{}') into expired
  from followtrain_v2.trains
  where expires_at < now() and id not ilike 'DEMO%';

  delete from followtrain_v2.analytics where train_id = any(expired);
  delete from followtrain_v2.activity_log where train_id = any(expired);
  delete from followtrain_v2.participants where train_id = any(expired);
  delete from followtrain_v2.trains where id = any(expired);
  return cardinality(expired);
end;
$$;

-- Only pg_cron (running as postgres) should call cleanup, not the Data API.
revoke execute on function followtrain_v2.cleanup_expired_trains() from public, anon, authenticated;

-- ---------------------------------------------------------------- realtime

do $$
begin
  if not exists (select 1 from pg_publication_tables
                 where pubname = 'supabase_realtime' and schemaname = 'followtrain_v2' and tablename = 'participants') then
    alter publication supabase_realtime add table followtrain_v2.participants;
  end if;
  if not exists (select 1 from pg_publication_tables
                 where pubname = 'supabase_realtime' and schemaname = 'followtrain_v2' and tablename = 'activity_log') then
    alter publication supabase_realtime add table followtrain_v2.activity_log;
  end if;
end $$;

-- ---------------------------------------------------------------- cleanup job

-- pg_cron is a built-in Supabase extension (Integrations -> Cron in the
-- dashboard does the same thing). Scheduling under an existing name
-- replaces that job, so re-running this is safe.
create extension if not exists pg_cron;

select cron.schedule(
  'followtrain-cleanup-expired-trains',
  '0 * * * *',
  $$select followtrain_v2.cleanup_expired_trains()$$
);
