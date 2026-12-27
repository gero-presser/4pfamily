-- In Supabase Dashboard einmalig konfigurieren:
-- Erweiterungen pg_cron und pg_net aktivieren.
-- Edge Function generate-food-suggestion deployen.
-- CRON_SECRET in Supabase Edge-Function-Secrets setzen und dieselben Werte
-- für 4pfamily_cron_secret und 4pfamily_supabase_url in Vault hinterlegen.

select cron.schedule(
  '4pfamily-daily-food-suggestion',
  '0 * * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = '4pfamily_supabase_url') || '/functions/v1/generate-food-suggestion',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = '4pfamily_cron_secret'),
      'Content-Type', 'application/json'
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  );
  $$
);
