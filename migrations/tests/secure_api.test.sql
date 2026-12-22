-- Access checks for secure_api.sql, run as the anon role the browser uses.
-- See "Testing" in the README. Any failure raises and stops psql.
\set ON_ERROR_STOP on
set client_min_messages = notice;

create function pg_temp.fails(p_sql text, p_expected text) returns void language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then
    if sqlerrm not like '%' || p_expected || '%' then
      raise exception 'expected "%" but got "%" from: %', p_expected, sqlerrm, p_sql;
    end if;
    return;
  end;
  raise exception 'should have failed with "%": %', p_expected, p_sql;
end $$;
create function pg_temp.ok(p_value boolean, p_label text) returns void language plpgsql as $$
begin
  if p_value is distinct from true then raise exception 'FAILED: %', p_label; end if;
end $$;

-- A row written by the old app, to prove existing hosts keep access.
insert into followtrain_v2.trains (id, name, expires_at) values ('OLD123', 'Expired', now() - interval '1 hour');

set role anon;
create temp table ctx (k text primary key, v jsonb);

-- 1. No direct table access of any kind.
select pg_temp.fails(format('select * from followtrain_v2.%I', t), 'permission denied') from unnest(array['trains','participants','activity_log','analytics']) t;
select pg_temp.fails('insert into followtrain_v2.trains (id, name) values (''HACK01'', ''x'')', 'permission denied');
select pg_temp.fails('update followtrain_v2.participants set is_host = true', 'permission denied');
select pg_temp.fails('delete from followtrain_v2.trains', 'permission denied');

-- 2. Internal functions are not callable.
select pg_temp.fails('select followtrain_v2.cleanup_expired_trains()', 'permission denied');
select pg_temp.fails('select followtrain_v2._delete_trains(array[''OLD123''])', 'permission denied');
select pg_temp.fails('select followtrain_v2._require_host(''OLD123'', ''x'')', 'permission denied');
select pg_temp.fails('select followtrain_v2._log(''OLD123'', null, ''x'', ''x'')', 'permission denied');

-- 3. Create, join, read.
insert into ctx values ('host', followtrain_v2.create_train(' Party ', '{"name":"Hana","instagram":"hana.sg"}'));
insert into ctx values ('other', followtrain_v2.create_train('Elsewhere', '{"name":"Omar"}'));
insert into ctx select 'ann', followtrain_v2.join_train(v->>'id', '{"name":"Ann","whatsapp":"6591234567","telegram":"ann_t","discord":"ann.d","github":"ann","facebook":"ann.f"}') from ctx where k = 'host';
insert into ctx select 'ben', followtrain_v2.join_train(v->>'id', '{"name":"Ben O''Brien"}') from ctx where k = 'host';

create function pg_temp.id() returns text language sql as $$ select v->>'id' from ctx where k = 'host' $$;
create function pg_temp.tok(who text) returns text language sql as $$ select v->>'token' from ctx where k = who $$;
create function pg_temp.train(who text default null) returns jsonb language sql as $$ select followtrain_v2.get_train(pg_temp.id(), pg_temp.tok(who)) $$;
create function pg_temp.pid(p_name text) returns uuid language sql as $$
  select (p->>'id')::uuid from jsonb_array_elements(pg_temp.train()->'participants') p where p->>'name' = p_name $$;

select pg_temp.ok(pg_temp.id() ~ '^[A-Z2-9]{6}$', 'six character code');
select pg_temp.ok(pg_temp.train()->>'name' = 'Party', 'name is trimmed');
select pg_temp.ok(jsonb_array_length(pg_temp.train()->'participants') = 3, 'three participants');
select pg_temp.ok(pg_temp.train()->'participants'->1 @> '{"whatsapp":"6591234567","telegram":"ann_t","discord":"ann.d","github":"ann","facebook":"ann.f"}', 'every handle is saved');
select pg_temp.ok(followtrain_v2.get_train(lower(pg_temp.id())) is not null, 'code is case insensitive');
select pg_temp.ok(followtrain_v2.get_train('NOPE99') is null, 'unknown code');
select pg_temp.ok(followtrain_v2.get_train('OLD123') is null, 'expired train is not readable');

-- 4. No token or hash leaks, and "me" only matches the caller.
select pg_temp.ok(pg_temp.train('host')::text !~* 'token|hash', 'no token fields in output');
select pg_temp.ok(position(pg_temp.tok('ann') in pg_temp.train('host')::text) = 0, 'guest token not in output');
select pg_temp.ok(pg_temp.train()->'me' = 'null', 'anonymous viewer is nobody');
select pg_temp.ok((pg_temp.train('host')->'me'->>'is_host')::boolean, 'host recognised');
select pg_temp.ok(not (pg_temp.train('ann')->'me'->>'is_host')::boolean, 'guest is not host');
select pg_temp.ok(pg_temp.train('other')->'me' = 'null', 'host of another train is nobody here');

-- 5. Cross-user access: guests, other hosts and public row ids get nowhere.
select pg_temp.fails(format('select followtrain_v2.%s', c), 'NOT_ALLOWED') from (
  select format(f, pg_temp.id(), t) c
  from unnest(array[pg_temp.tok('ann'), pg_temp.tok('other'), pg_temp.pid('Hana')::text, '']) t,
       unnest(array['rename_train(%L, %L, ''x'')', 'set_train_locked(%L, %L, true)', 'clear_train(%L, %L)', 'end_train(%L, %L)']) f) q;
select pg_temp.fails(format('select followtrain_v2.end_train(%L, null)', pg_temp.id()), 'NOT_ALLOWED');
select pg_temp.fails(format('select followtrain_v2.update_participant(%L, %L, ''{"name":"x"}'')', pg_temp.id(), t), 'NOT_ALLOWED')
  from unnest(array[pg_temp.tok('other'), pg_temp.pid('Ann')::text, null]) t;
select pg_temp.fails(format('select followtrain_v2.remove_participant(%L, %L, %L)', pg_temp.id(), pg_temp.tok('ann'), pg_temp.pid('Ben O''Brien')), 'NOT_ALLOWED');
select pg_temp.fails(format('select followtrain_v2.remove_participant(%L, %L, %L)', pg_temp.id(), pg_temp.tok('other'), pg_temp.pid('Ann')), 'NOT_ALLOWED');
select pg_temp.fails(format('select followtrain_v2.remove_participant(%L, %L, %L)', pg_temp.id(), pg_temp.tok('host'), pg_temp.pid('Hana')), 'NOT_ALLOWED');

-- 6. Bad input.
select pg_temp.fails(format('select followtrain_v2.join_train(%L, %L)', pg_temp.id(), p), e) from (values
  ('{"name":"  "}', 'INVALID_NAME'), ('{}', 'INVALID_NAME'),
  ('{"name":"x","linkedin":"javascript:alert(1)"}', 'INVALID_HANDLE'),
  ('{"name":"x","avatar":"https://evil.example/a.png"}', 'INVALID_AVATAR'),
  (format('{"name":"x","bio":"%s"}', repeat('b', 101)), 'INVALID_BIO')) v(p, e);
select pg_temp.fails('select followtrain_v2.create_train('''', ''{"name":"x"}'')', 'INVALID_TRAIN_NAME');
select pg_temp.fails('select followtrain_v2.join_train(''OLD123'', ''{"name":"x"}'')', 'TRAIN_NOT_FOUND');
select pg_temp.ok(jsonb_array_length(pg_temp.train()->'participants') = 3, 'bad joins left nothing behind');

-- 7. What should work: self edit, lock, kick (used to fail on a foreign key), leave, clear, end.
select followtrain_v2.update_participant(pg_temp.id(), pg_temp.tok('ann'), '{"name":"Ann","instagram":"ann.new","is_host":true}');
select pg_temp.ok(pg_temp.train('ann')->'participants'->1->>'instagram' = 'ann.new', 'own entry updated');
select pg_temp.ok(not (pg_temp.train('ann')->'me'->>'is_host')::boolean, 'cannot promote self to host');
select followtrain_v2.set_train_locked(pg_temp.id(), pg_temp.tok('host'), true);
select pg_temp.fails(format('select followtrain_v2.join_train(%L, ''{"name":"Late"}'')', pg_temp.id()), 'TRAIN_LOCKED');
select followtrain_v2.set_train_locked(pg_temp.id(), pg_temp.tok('host'), false);
select followtrain_v2.remove_participant(pg_temp.id(), pg_temp.tok('host'), pg_temp.pid('Ann'));
select followtrain_v2.remove_participant(pg_temp.id(), pg_temp.tok('ben'), pg_temp.pid('Ben O''Brien'));
select pg_temp.ok(jsonb_array_length(pg_temp.train()->'participants') = 1, 'kick and leave');
select pg_temp.ok(pg_temp.train()->'activities' @> '[{"type":"leave","name":"Ann"},{"type":"lock","name":"Hana"}]', 'activity recorded');
select followtrain_v2.join_train(pg_temp.id(), '{"name":"Cat"}');
select followtrain_v2.clear_train(pg_temp.id(), pg_temp.tok('host'));
select pg_temp.ok((pg_temp.train('host')->'me'->>'is_host')::boolean and jsonb_array_length(pg_temp.train()->'participants') = 1, 'host survives clearing');
select followtrain_v2.rename_train(pg_temp.id(), pg_temp.tok('host'), 'After party');
select pg_temp.ok(pg_temp.train()->>'name' = 'After party', 'renamed');
select followtrain_v2.end_train(pg_temp.id(), pg_temp.tok('host'));
select pg_temp.ok(pg_temp.train() is null, 'ended train is gone');

-- 8. Cleanup removes expired trains only.
reset role;
select pg_temp.ok(followtrain_v2.cleanup_expired_trains() = 1, 'one expired train removed');
select pg_temp.ok((select count(*) from followtrain_v2.trains) = 1, 'live train kept');
select 'ALL ACCESS CHECKS PASSED' as result;
