-- Additive Migration: Update-Recht für app_settings ergänzen.
-- Die vorhandene RLS-Policy "settings admins update" bleibt maßgeblich.
grant update on table public.app_settings to authenticated;
