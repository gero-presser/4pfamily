# 4Pfamily

Mobile-first PWA für die abendliche Hunderunde. Diese Implementierung enthält keine allgemeinen Aufgaben oder Aufgabenlogbücher.

## Lokale Entwicklung

1. `npm install`
2. `.env.example` als lokale, nicht eingecheckte `.env` kopieren.
3. Nur Projekt-URL und Publishable Key eintragen.
4. `npm run dev`

Keine Secret-/Service-Role-Schlüssel oder privaten Keys in das Repository oder Browser-Build eintragen.

## Täglicher Essenstipp

Der Essenstipp wird ausschließlich durch die Edge Function um 06:00 Uhr deutscher Zeit
erzeugt. Ein Datenbankeintrag begrenzt die Generierung auf einen Versuch pro Tag,
auch wenn mehrere Aufrufe gleichzeitig eintreffen. Schlägt dieser Versuch fehl,
bleibt die App nutzbar; ein neuer Versuch erfolgt erst am nächsten Tag.

Für den Cron-Job `pg_cron` und `pg_net` aktivieren. In Supabase Vault werden
`4pfamily_supabase_url` und `4pfamily_cron_secret` benötigt. Letzteres muss dem
Edge-Function-Secret `CRON_SECRET` entsprechen; zusätzlich benötigt die Function
das Secret `OPENAI_API_KEY`. `Verify JWT` muss ausschließlich für diese Function
deaktiviert sein, da sie das Cron-Secret selbst prüft. Die Datei
`supabase/cron_food_suggestion.sql` enthält die Zeitplanung.

## Supabase

Migrationen liegen in `supabase/migrations` und werden in dieser Reihenfolge angewendet. Keine produktiven Daten oder Accounts werden per Migration angelegt.

Im Supabase-Dashboard müssen vor Betrieb bestätigt werden:

- Auth-Provider und sichere Redirect-/Site-URLs für lokale Umgebung, Test und Produktion.
- Öffentliche Registrierung abschalten.
- Die vier individuellen Accounts anlegen und E-Mail-Bestätigung/Invite-Verhalten festlegen.
- Die Auth-User-IDs in `public.family_members` den Namen/Rollen Gero/Ivonne (`admin`) sowie Nick/Bob (`reader`) zuordnen.
- RLS und Policies prüfen; nur der Publishable Key darf für den Browser genutzt werden.
- Vor produktiven Schemaänderungen Backup/Restore-Punkt prüfen und für Produktionsdaten eine Migration ausdrücklich freigeben.
- Realtime und API-Schema-Exposure prüfen; für V1 ist Realtime nicht erforderlich.

Die Test-UUIDs in `tests/rls.test.sql` sind synthetisch und enthalten keine echten Familienangaben.

## Tests und Build

```sh
npm test
npm run build
npm run audit
```

RLS-/Negativtests können mit der Supabase-CLI gegen ein Testprojekt ausgeführt werden:

```sh
supabase test db
```

Es dürfen keine Datenbank-Resets oder destruktiven Migrationen auf produktiven Daten ausgeführt werden.
