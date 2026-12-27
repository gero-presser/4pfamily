-- Erst nach Backup, Freigabe und Deployment der Edge Function ausführen.
-- pg_cron und pg_net müssen aktiviert sein; die bestehenden Vault-Einträge
-- 4pfamily_supabase_url und 4pfamily_cron_secret werden wiederverwendet.
do $$
begin
  if (select count(*) from vault.decrypted_secrets where name = '4pfamily_supabase_url' and decrypted_secret <> '') <> 1
    or (select count(*) from vault.decrypted_secrets where name = '4pfamily_cron_secret' and decrypted_secret <> '') <> 1 then
    raise exception 'Die beiden erforderlichen Vault-Einträge fehlen oder sind nicht eindeutig';
  end if;
end;
$$;

select cron.schedule(
  '4pfamily-good-news',
  '0 * * * *',
  $cron$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = '4pfamily_supabase_url') || '/functions/v1/generate-good-news',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = '4pfamily_cron_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  )
  where extract(hour from now() at time zone 'Europe/Berlin') in (6, 14, 22);
  $cron$
);
