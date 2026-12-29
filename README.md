# 4Pfamily

Mobile-first PWA für die Hunderunde und die Familienorganisation.

## Lokale Entwicklung

1. `npm install`
2. `.env.example` als lokale, nicht eingecheckte `.env` kopieren.
3. Nur Projekt-URL und Publishable Key eintragen.
4. `npm run dev`

Keine Secret-/Service-Role-Schlüssel oder privaten Keys in das Repository oder Browser-Build eintragen.

## To Dos

Gero und Ivonne können Aufgaben für alle vier Familienmitglieder anlegen und
bearbeiten. Die Eltern sehen alle Aufgaben; Nick und Bob sehen und bearbeiten
nur den Status ihrer jeweils eigenen Aufgaben. Die Leserechte werden auch in
der Datenbank durch RLS durchgesetzt.

## Besondere Termine

Auf der Übersicht erscheint ein Hinweis; anstehende Familienereignisse haben
Vorrang und erscheinen höchstens zehn Tage vorher, NRW-Ferienanfänge fünf und
allgemeine Anlässe drei Tage vorher. Am Tag selbst erscheinen alle heutigen
Termine hervorgehoben, auch wenn sie zuvor ausgeblendet wurden. Ausblendungen
gelten für das Mitglied und den einzelnen Termin, auch auf anderen Geräten;
ein Ausblenden am Ereignistag gilt für diesen Tag. Für Weihnachten, Silvester,
Geburtstage und Ostern erscheinen kurze, nicht blockierende Animationen. Bei
aktivierter Einstellung für reduzierte Bewegung werden sie nicht angezeigt.
Jahreswechsel, Sommerzeit und Ostersonntag werden anhand des Berliner Datums berücksichtigt.
Geburtstage und Hochzeitstag werden ohne Geburtsjahre ausschließlich in der
privaten Datenbank gepflegt und nicht ins Repository übernommen.

Die Edge Function `calendar-nrw` liest Feiertage und Ferienanfänge von der
[OpenHolidays API](https://www.openholidaysapi.org/), deren Daten unter der
[ODbL](https://opendatacommons.org/licenses/odbl/1-0/) stehen. Sie sendet keine
Familien- oder Nutzerdaten an die Kalenderquelle. Bewegliche schulindividuelle
Ferientage sind nicht enthalten. Die serverseitige Kalenderkopie wird höchstens
einmal täglich aktualisiert; bei Fehlern werden vorhandene ältere Daten
gekennzeichnet oder die fehlende Verfügbarkeit angezeigt. Wiederholte
Aktualisierungsversuche sind auf einen Versuch je zehn Minuten begrenzt.
Die Function benötigt ausschließlich die von Supabase bereitgestellten
serverseitigen Schlüssel und prüft Anmeldung und aktive Mitgliedschaft.
Schema und Function zunächst in einem separaten Testprojekt prüfen; vor einer
produktiven Migration ein aktuelles Backup sicherstellen.

## Täglicher Essenstipp

Der Essenstipp wird ausschließlich durch die Edge Function um 06:00 Uhr deutscher Zeit
erzeugt. Ein Datenbankeintrag begrenzt die Generierung auf einen Versuch pro Tag,
auch wenn mehrere Aufrufe gleichzeitig eintreffen. Schlägt dieser Versuch fehl,
bleibt die App nutzbar; ein neuer Versuch erfolgt erst am nächsten Tag.
Für die Empfehlung werden bis zu zehn am besten und zehn am schlechtesten
bewertete Speisen mit Durchschnitt und Anzahl der Bewertungen sowie höchstens
30 frühere Vorschlagsnamen an OpenAI übermittelt. Unbewertete Gerichte werden
nicht als positive oder negative Beispiele verwendet. Bei weniger als 20
bewerteten Gerichten werden beide Gruppen ohne Überschneidungen aufgeteilt.

Für den Cron-Job `pg_cron` und `pg_net` aktivieren. In Supabase Vault werden
`4pfamily_supabase_url` und `4pfamily_cron_secret` benötigt. Letzteres muss dem
Edge-Function-Secret `CRON_SECRET` entsprechen; zusätzlich benötigt die Function
das Secret `OPENAI_API_KEY`. `Verify JWT` muss ausschließlich für diese Function
deaktiviert sein, da sie das Cron-Secret selbst prüft. Die Datei
`supabase/cron_food_suggestion.sql` enthält die Zeitplanung.

## 4P Good News

Die Startseite zeigt eine gemeinsame Nachricht; Ausblendungen gelten nur für das
jeweilige Mitglied. Das Aktualisieren der App liest ausschließlich vorhandene
Daten und startet keine KI. Nach 48 Stunden wird die Nachricht als älter
gekennzeichnet, nach sieben Tagen nicht mehr angezeigt.

Die Quellen sind die [Europäische Kommission](https://commission.europa.eu/legal-notice_en)
und [Horizon Magazine](https://projects.research-and-innovation.ec.europa.eu/en/horizon-magazine/republish-our-stories)
(jeweils CC BY 4.0, soweit für die verwendeten Inhalte anwendbar). Auszüge
werden nur kurzzeitig zur Auswahl verarbeitet; gespeichert werden Metadaten und
eine gekennzeichnete KI-Zusammenfassung. Quelle, Autor und Original werden
angegeben. WDR und Tagesschau werden wegen ihrer Nutzungsbedingungen nicht an
OpenAI weitergegeben; ein geeigneter Dortmunder Feed ist derzeit nicht
nachgewiesen. Die geografische und thematische Abdeckung ist daher begrenzt.

Der ausschließlich serverseitige Prozess nutzt `gpt-4o-mini`, maximal einmal pro
Berliner Zeitslot und dreimal pro Tag. Eine atomare Datenbankreservierung schützt
gegen doppelte Aufrufe; bei Fehlern erfolgt kein erneuter Versuch im selben Slot.
Die KI erhält nur begrenzte RSS-Metadaten und darf nur gelieferte IDs auswählen;
Links stammen ausschließlich aus zulässigen Feeds. RSS-Inhalte sind
unvertrauenswürdig und werden nicht als Anweisungen verwendet. Wie bei allen
Sprachmodellen lassen sich jedoch sachliche Fehler oder die Beeinflussung durch
manipulierte Texte nicht vollständig technisch ausschließen.

### Einrichtung und Betrieb

1. Zunächst ein **separates Testprojekt** verwenden, Migrationen in der
   vorgesehenen Reihenfolge anwenden und Anmeldungen sowie RLS testen.
2. `generate-good-news` in diesem Projekt bereitstellen. Supabase stellt
   `SUPABASE_URL` und `SUPABASE_SERVICE_ROLE_KEY` serverseitig bereit;
   zusätzlich müssen `OPENAI_API_KEY` und `CRON_SECRET` als Edge-Function-Secrets
   vorhanden sein. Keine Secret-Werte in Dateien, Chat oder Browser hinterlegen.
3. Für **diese Function** die Supabase-JWT-Prüfung beim Deployment deaktivieren
   (`--no-verify-jwt`); stattdessen prüft die Function selbst den bestehenden
   `CRON_SECRET`. Die JWT-Einstellung anderer Functions bleibt unverändert.
4. `pg_cron`, `pg_net` und Vault im Testprojekt aktivieren und dort die
   Vault-Einträge `4pfamily_supabase_url` und `4pfamily_cron_secret` anlegen.
   Der Secret-Wert muss dem gleichnamigen Edge-Secret entsprechen.
   Anschließend `supabase/cron_good_news.sql` ausführen. Der stündliche Cron
   prüft die Berliner Ortszeit und löst nur um 06:00, 14:00 und 22:00 Uhr aus;
   die Datenbank prüft den Slot erneut und berücksichtigt die Zeitumstellung.
5. Testläufe, RLS, individuelle Ausblendung, Protokolle und die OpenAI-Nutzung
   prüfen. Der Cron meldet zunächst nur die HTTP-Einreihung; den Erfolg der
   Function separat in den Edge-Logs und `good_news_runs` kontrollieren.
   OpenAI-Fehler werden nur mit HTTP-Status und einem zugelassenen Fehlercode
   protokolliert, nicht mit Schlüsseln oder Nachrichteninhalten.
6. **Produktion:** Erst nach vorhandenem aktuellem Backup und ausdrücklicher
   Freigabe Migration, Function und Cron in dieser Reihenfolge bereitstellen.
   Keine Datenbank-Resets oder destruktiven Migrationen ausführen.

### Zeitlich begrenzte KI-Diagnose

Für die Fehlersuche kann ausschließlich der Datenbankbesitzer gezielt
`request_manual_ai_run('food')` oder `request_manual_ai_run('news')` aufrufen.
Die Anfrage nutzt serverseitige Vault-Einträge und ein einmalig verwendbares,
fünf Minuten gültiges Ticket. Sie ist nicht für App-Benutzer freigegeben.
Je Funktion sind insgesamt höchstens 100 manuelle Anfragen zulässig,
einschließlich bereits erfolgter Anfragen. Der Zugang endet automatisch am
1. Januar 2027 um 00:00 Uhr Berliner Zeit; die Diagnoseeinrichtung muss
anschließend entfernt werden.

Manuelle Läufe können echte KI-Kosten und sichtbare Änderungen auslösen. Ein
vorhandener Essenstipp wird nicht ersetzt. Reguläre Zeitfenster und
Versuchssperren bleiben unberührt. In `ai_manual_requests` lässt sich die
HTTP-Anfrage und bei Good News der zugehörige Eintrag in `good_news_runs`
nachschlagen; die HTTP-Antwort muss zusätzlich kontrolliert werden. Bei
OpenAI-Fehlern protokollieren beide Functions nur den HTTP-Status und einen
zugelassenen Fehlercode, keine Schlüssel, Rohantworten oder Inhalte.
Ein Datenbankbesitzer kann mit `request_manual_food_preview()` einen
Essenstipp-Probelauf auslösen, ohne den heutigen Vorschlag zu ändern. Die
Vorschau zählt zum selben manuellen Budget und wird ausschließlich im
zugriffsbeschränkten Diagnoseeintrag gespeichert.

## Schule

Hauptbereich „Schule“ (Navigation unten) für Arbeiten und Tests von Nick und Bob.

- **Datenmodell:** Tabelle `public.school_events` (Migration `20261229100000_school_events.sql`): `id`, `child_id` (→ `auth.users`), `event_type` (`Arbeit`/`Test`/`Übungstag`; `Übungstag` kommt per Migration `20261229130000_school_event_type_uebungstag.sql`), `subject` (Text), `event_date` (`date`, ohne Uhrzeit), `note`, `created_at`, `updated_at` (Trigger). Indizes auf `(child_id, event_date)` und `event_date`. Die Migration ist rein additiv.
- **Kinder/Eltern:** keine hartcodierten Namen. Eltern = aktive `family_members` mit Rolle `admin`, Kinder = aktive Mitglieder mit Rolle `reader` (Hilfsfunktion `is_school_child`).
- **Rechte (RLS):** Eltern lesen, erstellen, ändern und löschen alle Termine (Zuordnung nur zu Kindern). Kinder dürfen ausschließlich eigene Termine mit `event_date >= school_today()` lesen, anlegen, ändern und löschen; die Kinderzuordnung ist unveränderlich. Vergangene Termine sind für Kinder auch per direkter API-Abfrage nicht lesbar.
- **Archiv:** keine eigene Tabelle. Vergangen = `event_date < heute` in `Europe/Berlin` (`public.school_today()` in der Datenbank, `berlinToday()` im Client). Die Ansicht „Archiv“ gibt es nur für Eltern (neueste zuerst).
- **Fächer:** zentral in `src/school.ts` (`schoolSubjects`); neue Fächer oder Termintypen werden dort ergänzt, der Fachname wird als Text gespeichert. Datenzugriff liegt in `src/school.ts`, UI in `src/SchoolModule.tsx`.
- **Startseite/Bedienung:** Kachel „Schule“ zeigt die Zahl anstehender Termine („3 Termine“); „＋“ oben rechts wie in Wünsche. Karten zeigen Typ-Icon, Fach und Kind (Farben wie Hunderunde) sowie die Tage bis zum Termin (Hervorhebung ab ≤ 10 Tagen). Die Terminanzahl wird bei jedem Öffnen der Startseite neu geladen. Fächer alphabetisch, Datum deutsch (TT.MM.JJJJ); der native Datumsdialog folgt der Gerätesprache.
- **Deployment:** Migration einmalig mit `supabase db push` bzw. im SQL-Editor anwenden.
- **Tests:** `src/school.test.ts` (Datumslogik und RLS gegen die echte Migration via PGlite).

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

## 4P Pet (gemeinsames Familienwesen)

Ein kooperatives Tamagotchi-artiges Wesen (Fuchs-Drache) für die ganze Familie. Jedes aktive Familienmitglied darf pro Berliner Kalendertag genau eine Aktion ausführen (Füttern, Kuscheln, Ausruhen, Spielen).

- **Datenbank:** `supabase/migrations/20261229150000_pet.sql` (rein additiv: Tabellen `family_pets`, `pet_actions`, `pet_relationships`, `pet_events`, `pet_inventory`, `pet_stories`; RLS nur lesend, Schreiben ausschließlich über die RPCs `pet_hatch`, `pet_rename`, `perform_pet_action`, `pet_get_state`). Vor dem ersten Einsatz einspielen (`supabase db push` oder SQL-Editor).
- **Entscheidungen:** Die App kennt keine Familien-ID; „die Familie“ sind alle aktiven `family_members`, daher gibt es genau ein Wesen (Singleton-Index). Tageswechsel und automatische Pflege (+10 aufs niedrigste Bedürfnis je fehlender Aktion, höchstens bis 60) werden idempotent beim nächsten autorisierten Zugriff nachgeholt. Bedürfnisse sinken täglich um 8, nie unter 20. Kein Tod, keine Rangliste; Beziehungswerte sind nur für den jeweiligen Nutzer sichtbar.
- **Inhalte:** zentral in `src/petContent.ts`; Figur als lokales SVG in `src/PetCharacter.tsx`; Animationen per CSS mit `prefers-reduced-motion`-Unterstützung.
- **Tests:** `src/petDatabase.test.ts` (PGlite: Sicherheit, Zeitmodell, Spiellogik), `src/pet.test.tsx` (Client/UI).
- **Einschränkungen:** Nur In-App-Hinweise, kein Push; Synchronisation per Aktualisierung (Fokus/60 s) statt Realtime.
