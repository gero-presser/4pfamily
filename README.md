# 4Pfamily

Mobile-first PWA für die abendliche Hunderunde. Diese Implementierung enthält keine allgemeinen Aufgaben oder Aufgabenlogbücher.

## Lokale Entwicklung

1. `npm install`
2. `.env.example` als lokale, nicht eingecheckte `.env` kopieren.
3. Nur Projekt-URL und Publishable Key eintragen.
4. `npm run dev`

Keine Secret-/Service-Role-Schlüssel oder privaten Keys in das Repository oder Browser-Build eintragen.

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
