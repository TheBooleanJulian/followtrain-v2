-- FollowTrain: replaces direct table access with a small set of checked
-- functions. Run after shared_project.sql. Safe to re-run.
--
-- The anon role can only execute the functions granted at the bottom. Reading a
-- train needs its code. Changing anything needs the random token handed out
-- once by create_train / join_train; only its SHA-256 hash is stored.

-- ---------------------------------------------------------------- lock down tables

revoke all on all tables in schema followtrain_v2 from anon, authenticated;
alter default privileges in schema followtrain_v2 revoke all on tables from anon, authenticated;

-- RLS stays enabled with no policies, so access is denied even if a grant returns.
do $$
declare p record;
begin
  for p in select policyname, tablename from pg_policies where schemaname = 'followtrain_v2' loop
    execute format('drop policy %I on followtrain_v2.%I', p.policyname, p.tablename);
  end loop;
end $$;

drop function if exists followtrain_v2.log_activity(varchar, uuid, varchar, jsonb);
drop function if exists followtrain_v2.log_analytics(varchar, uuid, varchar, varchar);

-- Row changes are no longer broadcast; the app polls get_train instead.
do $$
declare t text;
begin
  foreach t in array array['participants', 'activity_log'] loop
    if exists (select 1 from pg_publication_tables
               where pubname = 'supabase_realtime' and schemaname = 'followtrain_v2' and tablename = t) then
      execute format('alter publication supabase_realtime drop table followtrain_v2.%I', t);
    end if;
  end loop;
end $$;

-- ---------------------------------------------------------------- columns and keys

alter table followtrain_v2.participants add column if not exists token_hash text;
update followtrain_v2.participants
  set token_hash = encode(sha256(convert_to(admin_token, 'UTF8')), 'hex')
  where token_hash is null and admin_token is not null;
alter table followtrain_v2.participants alter column discord_id type varchar(32);
create index if not exists participants_train_id_idx on followtrain_v2.participants (train_id);
create index if not exists activity_log_train_id_idx on followtrain_v2.activity_log (train_id);

-- Removing a participant used to fail as soon as they had an activity entry.
alter table followtrain_v2.activity_log drop constraint if exists activity_log_participant_id_fkey;
alter table followtrain_v2.activity_log add constraint activity_log_participant_id_fkey
  foreign key (participant_id) references followtrain_v2.participants(id) on delete set null;
alter table followtrain_v2.analytics drop constraint if exists analytics_participant_id_fkey;
alter table followtrain_v2.analytics add constraint analytics_participant_id_fkey
  foreign key (participant_id) references followtrain_v2.participants(id) on delete cascade;

-- ---------------------------------------------------------------- internal helpers

create or replace function followtrain_v2._hash(p_token text) returns text
language sql immutable
set search_path = pg_catalog, pg_temp
as $$ select encode(sha256(convert_to(p_token, 'UTF8')), 'hex') $$;

create or replace function followtrain_v2._new_token() returns text
language sql volatile
set search_path = pg_catalog, pg_temp
as $$ select replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '') $$;

create or replace function followtrain_v2._log(p_train text, p_participant uuid, p_action text, p_name text) returns void
language sql volatile
set search_path = pg_catalog, pg_temp
as $$
  insert into followtrain_v2.activity_log (train_id, participant_id, action_type, action_details)
  values (p_train, p_participant, p_action, jsonb_build_object('name', p_name));
$$;

-- The host's display name if the token belongs to the host of a live train; raises otherwise.
create or replace function followtrain_v2._require_host(p_train text, p_token text) returns text
language plpgsql stable
set search_path = pg_catalog, pg_temp
as $$
declare v_name text;
begin
  select p.display_name into v_name
  from followtrain_v2.participants p join followtrain_v2.trains t on t.id = p.train_id
  where p.train_id = p_train and p.is_host and t.expires_at > now()
    and p.token_hash = followtrain_v2._hash(p_token);
  if not found then raise exception 'NOT_ALLOWED'; end if;
  return v_name;
end $$;

-- Validates a profile from the client: {name, bio, avatar, <platform>: handle, ...}.
create or replace function followtrain_v2._check_profile(p jsonb) returns void
language plpgsql immutable
set search_path = pg_catalog, pg_temp
as $$
declare k text;
begin
  if length(trim(coalesce(p->>'name', ''))) not between 1 and 100 then raise exception 'INVALID_NAME'; end if;
  if length(coalesce(p->>'bio', '')) > 100 then raise exception 'INVALID_BIO'; end if;
  -- Handles only, never URLs: links are built in the app, so nobody can plant a javascript: link.
  foreach k in array array['instagram','tiktok','twitter','linkedin','youtube','twitch','facebook',
                           'whatsapp','telegram','discord','github','wechat','line'] loop
    if coalesce(p->>k, '') <> '' and p->>k !~ '^[A-Za-z0-9._%-]{1,100}$' then
      raise exception 'INVALID_HANDLE';
    end if;
  end loop;
  if coalesce(p->>'avatar', '') <> '' and p->>'avatar' !~ '^https://unavatar\.io/[a-z]+/[A-Za-z0-9._%-]{1,100}$' then
    raise exception 'INVALID_AVATAR';
  end if;
end $$;

create or replace function followtrain_v2._add_participant(p_train text, p jsonb, p_host boolean, p_token text) returns uuid
language plpgsql volatile
set search_path = pg_catalog, pg_temp
as $$
declare v_id uuid;
begin
  perform followtrain_v2._check_profile(p);
  insert into followtrain_v2.participants (
    train_id, display_name, bio, avatar_url, is_host, token_hash,
    instagram_username, tiktok_username, twitter_username, linkedin_username, youtube_username,
    twitch_username, facebook_username, whatsapp_number, telegram_username, discord_id,
    github_username, wechat_username, line_username)
  values (
    p_train, trim(p->>'name'), nullif(trim(p->>'bio'), ''), nullif(p->>'avatar', ''), p_host, followtrain_v2._hash(p_token),
    nullif(p->>'instagram', ''), nullif(p->>'tiktok', ''), nullif(p->>'twitter', ''), nullif(p->>'linkedin', ''), nullif(p->>'youtube', ''),
    nullif(p->>'twitch', ''), nullif(p->>'facebook', ''), nullif(p->>'whatsapp', ''), nullif(p->>'telegram', ''), nullif(p->>'discord', ''),
    nullif(p->>'github', ''), nullif(p->>'wechat', ''), nullif(p->>'line', ''))
  returning id into v_id;
  return v_id;
end $$;

-- ---------------------------------------------------------------- public API

-- Everything the train page shows, or null if the code is unknown or expired.
create or replace function followtrain_v2.get_train(p_train_id text, p_token text default null) returns jsonb
language sql stable security definer
set search_path = pg_catalog, pg_temp
as $$
  select jsonb_build_object(
    'id', t.id, 'name', t.name, 'locked', t.locked, 'expires_at', t.expires_at,
    'me', (select jsonb_build_object('id', p.id, 'is_host', p.is_host)
           from followtrain_v2.participants p
           where p.train_id = t.id and p.token_hash = followtrain_v2._hash(p_token)),
    'participants', coalesce((
      select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
        'id', p.id, 'name', p.display_name, 'bio', p.bio, 'avatar', p.avatar_url, 'is_host', p.is_host,
        'instagram', p.instagram_username, 'tiktok', p.tiktok_username, 'twitter', p.twitter_username,
        'linkedin', p.linkedin_username, 'youtube', p.youtube_username, 'twitch', p.twitch_username,
        'facebook', p.facebook_username, 'whatsapp', p.whatsapp_number, 'telegram', p.telegram_username,
        'discord', p.discord_id, 'github', p.github_username, 'wechat', p.wechat_username, 'line', p.line_username
      )) order by p.joined_at, p.id)
      from followtrain_v2.participants p where p.train_id = t.id), '[]'),
    'activities', coalesce((
      select jsonb_agg(jsonb_build_object('id', a.id, 'type', a.action_type, 'name', a.action_details->>'name', 'at', a.created_at)
                       order by a.created_at desc)
      from (select * from followtrain_v2.activity_log where train_id = t.id order by created_at desc limit 50) a), '[]'))
  from followtrain_v2.trains t
  where t.id = upper(p_train_id) and t.expires_at > now();
$$;

create or replace function followtrain_v2.create_train(p_name text, p_host jsonb) returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; -- no 0/O, 1/I/L
  v_id text; v_bytes bytea; v_token text := followtrain_v2._new_token(); v_participant uuid;
begin
  if length(trim(coalesce(p_name, ''))) not between 1 and 50 then raise exception 'INVALID_TRAIN_NAME'; end if;
  -- Backstop against scripts filling the shared database.
  if (select count(*) from followtrain_v2.trains where created_at > now() - interval '1 hour') >= 300 then
    raise exception 'TOO_BUSY';
  end if;
  for attempt in 1..5 loop
    v_bytes := uuid_send(gen_random_uuid());
    select string_agg(substr(alphabet, get_byte(v_bytes, i) % length(alphabet) + 1, 1), '') into v_id from generate_series(0, 5) i;
    insert into followtrain_v2.trains (id, name, locked, expires_at)
      values (v_id, trim(p_name), false, now() + interval '72 hours') on conflict (id) do nothing;
    exit when found;
    v_id := null;
  end loop;
  if v_id is null then raise exception 'TOO_BUSY'; end if;
  v_participant := followtrain_v2._add_participant(v_id, p_host, true, v_token);
  perform followtrain_v2._log(v_id, v_participant, 'join', trim(p_host->>'name'));
  return jsonb_build_object('id', v_id, 'token', v_token);
end $$;

create or replace function followtrain_v2.join_train(p_train_id text, p_profile jsonb) returns jsonb
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare v_locked boolean; v_token text := followtrain_v2._new_token(); v_participant uuid;
begin
  -- The row lock makes the locked check and the size cap hold under simultaneous joins.
  select locked into v_locked from followtrain_v2.trains where id = p_train_id and expires_at > now() for update;
  if not found then raise exception 'TRAIN_NOT_FOUND'; end if;
  if v_locked then raise exception 'TRAIN_LOCKED'; end if;
  if (select count(*) from followtrain_v2.participants where train_id = p_train_id) >= 200 then
    raise exception 'TRAIN_FULL';
  end if;
  v_participant := followtrain_v2._add_participant(p_train_id, p_profile, false, v_token);
  perform followtrain_v2._log(p_train_id, v_participant, 'join', trim(p_profile->>'name'));
  return jsonb_build_object('id', p_train_id, 'token', v_token);
end $$;

-- Own entry only.
create or replace function followtrain_v2.update_participant(p_train_id text, p_token text, p_profile jsonb) returns void
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare v_id uuid;
begin
  perform followtrain_v2._check_profile(p_profile);
  update followtrain_v2.participants p set
    display_name = trim(p_profile->>'name'), bio = nullif(trim(p_profile->>'bio'), ''),
    instagram_username = nullif(p_profile->>'instagram', ''), tiktok_username = nullif(p_profile->>'tiktok', ''),
    twitter_username = nullif(p_profile->>'twitter', ''), linkedin_username = nullif(p_profile->>'linkedin', ''),
    youtube_username = nullif(p_profile->>'youtube', ''), twitch_username = nullif(p_profile->>'twitch', ''),
    facebook_username = nullif(p_profile->>'facebook', ''), whatsapp_number = nullif(p_profile->>'whatsapp', ''),
    telegram_username = nullif(p_profile->>'telegram', ''), discord_id = nullif(p_profile->>'discord', ''),
    github_username = nullif(p_profile->>'github', ''), wechat_username = nullif(p_profile->>'wechat', ''),
    line_username = nullif(p_profile->>'line', '')
  where p.train_id = p_train_id and p.token_hash = followtrain_v2._hash(p_token)
    and exists (select 1 from followtrain_v2.trains t where t.id = p_train_id and t.expires_at > now())
  returning p.id into v_id;
  if v_id is null then raise exception 'NOT_ALLOWED'; end if;
  perform followtrain_v2._log(p_train_id, v_id, 'update', trim(p_profile->>'name'));
end $$;

-- A guest may remove themself; the host may remove any guest. The host entry stays until the train ends.
create or replace function followtrain_v2.remove_participant(p_train_id text, p_token text, p_participant_id uuid) returns void
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare v_name text;
begin
  delete from followtrain_v2.participants p
  where p.id = p_participant_id and p.train_id = p_train_id and not p.is_host
    and exists (select 1 from followtrain_v2.participants me
                where me.train_id = p_train_id and me.token_hash = followtrain_v2._hash(p_token)
                  and (me.is_host or me.id = p.id))
  returning p.display_name into v_name;
  if v_name is null then raise exception 'NOT_ALLOWED'; end if;
  perform followtrain_v2._log(p_train_id, null, 'leave', v_name);
end $$;

create or replace function followtrain_v2.set_train_locked(p_train_id text, p_token text, p_locked boolean) returns void
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
declare v_host text := followtrain_v2._require_host(p_train_id, p_token);
begin
  update followtrain_v2.trains set locked = coalesce(p_locked, false) where id = p_train_id;
  perform followtrain_v2._log(p_train_id, null, case when p_locked then 'lock' else 'unlock' end, v_host);
end $$;

create or replace function followtrain_v2.rename_train(p_train_id text, p_token text, p_name text) returns void
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  perform followtrain_v2._require_host(p_train_id, p_token);
  if length(trim(coalesce(p_name, ''))) not between 1 and 50 then raise exception 'INVALID_TRAIN_NAME'; end if;
  update followtrain_v2.trains set name = trim(p_name) where id = p_train_id;
end $$;

-- Removes every guest and the activity history; the host stays so the train can be reused.
create or replace function followtrain_v2.clear_train(p_train_id text, p_token text) returns void
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  perform followtrain_v2._require_host(p_train_id, p_token);
  delete from followtrain_v2.activity_log where train_id = p_train_id;
  delete from followtrain_v2.participants where train_id = p_train_id and not is_host;
end $$;

create or replace function followtrain_v2._delete_trains(p_ids text[]) returns void
language sql volatile
set search_path = pg_catalog, pg_temp
as $$
  delete from followtrain_v2.analytics where train_id = any(p_ids);
  delete from followtrain_v2.activity_log where train_id = any(p_ids);
  delete from followtrain_v2.participants where train_id = any(p_ids);
  delete from followtrain_v2.trains where id = any(p_ids);
$$;

create or replace function followtrain_v2.end_train(p_train_id text, p_token text) returns void
language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  perform followtrain_v2._require_host(p_train_id, p_token);
  perform followtrain_v2._delete_trains(array[p_train_id]);
end $$;

-- Hourly pg_cron job. The demo train now lives in the browser, so nothing is exempt from expiry.
create or replace function followtrain_v2.cleanup_expired_trains() returns integer
language plpgsql security definer
set search_path = pg_catalog, pg_temp
as $$
declare v_ids text[];
begin
  select coalesce(array_agg(id::text), '{}') into v_ids from followtrain_v2.trains where expires_at < now();
  perform followtrain_v2._delete_trains(v_ids);
  return cardinality(v_ids);
end $$;

-- ---------------------------------------------------------------- grants

-- Postgres lets everyone execute new functions by default, so start from nothing.
-- Any function added to this schema later needs the same revoke.
revoke execute on all functions in schema followtrain_v2 from public, anon, authenticated;

grant execute on function
  followtrain_v2.get_train(text, text),
  followtrain_v2.create_train(text, jsonb),
  followtrain_v2.join_train(text, jsonb),
  followtrain_v2.update_participant(text, text, jsonb),
  followtrain_v2.remove_participant(text, text, uuid),
  followtrain_v2.set_train_locked(text, text, boolean),
  followtrain_v2.rename_train(text, text, text),
  followtrain_v2.clear_train(text, text),
  followtrain_v2.end_train(text, text)
to anon, authenticated;

notify pgrst, 'reload schema';
