-- Hosted Supabase only. Run once in the SQL editor, AFTER the app is published.
-- Replace the two values first. JOBS_SECRET must be the same one as in Vercel.
-- See docs/SETUP.md, "Phone notifications".

create extension if not exists pg_cron;
create extension if not exists pg_net;

select vault.create_secret('https://YOUR-APP.vercel.app', 'planner_url');
select vault.create_secret('YOUR_JOBS_SECRET', 'planner_jobs_secret');

select cron.schedule('planner-notifications', '* * * * *', $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'planner_url') || '/api/jobs/run',
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization',
      'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'planner_jobs_secret')),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000)
$$);

-- To check it:  select status, return_message, start_time from cron.job_run_details order by start_time desc limit 5;
--               select status_code, content, created from net._http_response order by created desc limit 5;
-- To stop it:   select cron.unschedule('planner-notifications');
