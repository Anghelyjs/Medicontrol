-- Programa el despachador de recordatorios cada minuto (Supabase Free incluye pg_cron y pg_net).
-- Vercel Hobby solo permite crons diarios, por eso el reloj de cada minuto vive aquí.
--
-- 1) En Supabase: Database → Extensions → habilita `pg_cron` y `pg_net`.
-- 2) Reemplaza TU_DOMINIO y TU_CRON_SECRET (el mismo valor que la variable CRON_SECRET en Vercel).
-- 3) Ejecuta este script UNA vez en el SQL Editor.

select cron.schedule(
  'medicontrol-dispatch',
  '* * * * *',
  $$
  select net.http_post(
    url := 'https://TU_DOMINIO/api/cron/dispatch',
    headers := jsonb_build_object('Authorization', 'Bearer TU_CRON_SECRET'),
    timeout_milliseconds := 20000
  );
  $$
);

-- Para quitarlo:  select cron.unschedule('medicontrol-dispatch');
-- Para ver ejecuciones:  select * from cron.job_run_details order by start_time desc limit 20;
