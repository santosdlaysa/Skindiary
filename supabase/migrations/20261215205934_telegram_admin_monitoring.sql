create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net;

grant usage on schema cron to postgres;
grant all privileges on all tables in schema cron to postgres;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to supabase_auth_admin;

create table if not exists public.telegram_monitor_state (
  id integer primary key check (id = 1),
  api_ok boolean not null,
  auth_status integer,
  rest_status integer,
  last_checked_at timestamptz not null default now()
);

alter table public.telegram_monitor_state enable row level security;
revoke all on table public.telegram_monitor_state from public, anon, authenticated;
grant all on table public.telegram_monitor_state to service_role;

create or replace function public.telegram_signup_metrics()
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select pg_catalog.jsonb_build_object(
    'total', pg_catalog.count(*),
    'today', pg_catalog.count(*) filter (
      where created_at >= (
        pg_catalog.date_trunc(
          'day',
          pg_catalog.now() at time zone 'America/Manaus'
        ) at time zone 'America/Manaus'
      )
    ),
    'last_7_days', pg_catalog.count(*) filter (
      where created_at >= pg_catalog.now() - interval '7 days'
    )
  )
  from auth.users;
$$;

revoke all on function public.telegram_signup_metrics() from public, anon, authenticated;
grant execute on function public.telegram_signup_metrics() to service_role;

create or replace function private.invoke_telegram_monitor(payload jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  hook_secret text;
begin
  select decrypted_secret
    into hook_secret
    from vault.decrypted_secrets
   where name = 'telegram_webhook_secret'
   limit 1;

  if hook_secret is null or hook_secret = '' then
    return;
  end if;

  perform net.http_post(
    url := 'https://oujxfokmpklqrvkywixf.supabase.co/functions/v1/telegram-admin',
    headers := pg_catalog.jsonb_build_object(
      'Content-Type', 'application/json',
      'x-telegram-hook-secret', hook_secret
    ),
    body := payload,
    timeout_milliseconds := 10000
  );
end;
$$;

revoke all on function private.invoke_telegram_monitor(jsonb) from public, anon, authenticated;
grant execute on function private.invoke_telegram_monitor(jsonb) to supabase_auth_admin;

create or replace function private.telegram_on_auth_user_created()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.invoke_telegram_monitor(
    pg_catalog.jsonb_build_object(
      'event', 'signup'
    )
  );
  return new;
end;
$$;

revoke all on function private.telegram_on_auth_user_created() from public, anon, authenticated;
grant execute on function private.telegram_on_auth_user_created() to supabase_auth_admin;

drop trigger if exists telegram_notify_new_signup on auth.users;
create trigger telegram_notify_new_signup
  after insert on auth.users
  for each row
  execute function private.telegram_on_auth_user_created();

select cron.unschedule(jobid)
  from cron.job
 where jobname in ('telegram-api-health-check', 'telegram-daily-metrics');

select cron.schedule(
  'telegram-api-health-check',
  '*/5 * * * *',
  $$select private.invoke_telegram_monitor('{"event":"health_check"}'::jsonb);$$
);

select cron.schedule(
  'telegram-daily-metrics',
  '0 13 * * *',
  $$select private.invoke_telegram_monitor('{"event":"daily_report"}'::jsonb);$$
);
