-- In Supabase Dashboard einmalig konfigurieren:
-- Erweiterungen pg_cron und pg_net aktivieren.
-- Edge Function generate-food-suggestion deployen.
-- CRON_SECRET in Supabase Edge-Function-Secrets setzen.

select cron.schedule(
  '4pfamily-daily-food-suggestion',
  '0 * * * *',
  $$
  select net.http_post(
    url := current_setting('app.settings.supabase_url') || '/functions/v1/generate-food-suggestion',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || current_setting('app.settings.cron_secret'),
      'Content-Type', 'application/json'
    ),
    body := '{}'::jsonb
  );
  $$
);
