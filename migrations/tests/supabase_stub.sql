-- The parts of a Supabase project the migrations expect, for a throwaway local Postgres.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create publication supabase_realtime;
create schema cron;
create function cron.schedule(text, text, text) returns bigint language sql as 'select 1::bigint';
