# 4Pfamily | Produktspezifikation Version 1.0

**Status:** Umsetzungsvorgabe für GitHub Copilot · **Sprache:** ausschließlich Deutsch · **Primärgerät:** iPhone, Hochformat

## 1. Zweck und bewusst enger Umfang
4Pfamily löst zunächst genau einen familiären Streitpunkt: Nick und Bob sollen sich bei der abendlichen Hunderunde fair abwechseln. Gero und Ivonne dokumentieren, wer tatsächlich dabei war. Die App zeigt für alle vier nachvollziehbar, wer als Nächstes dran ist. Gelegentlich gehen beide mit; manchmal keiner. Es gibt **keine allgemeine Aufgabenverwaltung** in Version 1.0. Die Architektur soll spätere Module ermöglichen, ohne heute ungenutzte Menüs oder Datenmodelle zu bauen.

## 2. Nutzer und Rechte
| Nutzer | Rolle | Darf sehen | Darf erfassen, korrigieren, löschen |
|---|---|---|---|
| Gero | Admin | Alles | Ja |
| Ivonne | Admin | Alles | Ja |
| Nick | Leser | Status, Verlauf, Statistik | Nein |
| Bob | Leser | Status, Verlauf, Statistik | Nein |

Vier individuell angemeldete und explizit freigegebene Accounts; keine öffentliche Registrierung. Schreibrechte müssen in der Datenbank durchgesetzt werden, nicht nur über die Oberfläche. Beide Admins sind gleichberechtigt.

## 3. Faire Regel: Wer ist als Nächstes dran?
**Verbindliche Regel für V1:** Zähle die dokumentierten Teilnahmen von Nick und Bob seit einem gemeinsamen, festgelegten Startdatum. Für jeden Abend zählt Nick +1, wenn „Nick“ oder „Beide“ erfasst wurde; Bob +1 bei „Bob“ oder „Beide“. „Keiner“ zählt für beide +0. Die Person mit der **geringeren Gesamtzahl** ist als Nächstes dran. Bei Gleichstand steht sichtbar **„?“** und der Hinweis „Beide gleich oft dabei“. Keine automatische Rotation oder willkürliche Auflösung des Gleichstands.

| Bisherige Teilnahmen | Anzeige |
|---|---|
| Nick 3, Bob 5 | **Nick ist dran** |
| Nick 6, Bob 4 | **Bob ist dran** |
| Nick 5, Bob 5 | **?** · Beide gleich oft dabei |
| Noch keine Einträge | **?** · Noch keine Grundlage |

Beide an einem Abend verändert den Abstand nicht; „Keiner“ verändert ihn ebenfalls nicht. Einträge für zurückliegende Tage werden vollständig berücksichtigt. Änderungen oder Löschungen berechnen den Status sofort neu. Die App behauptet nicht, dass jemand tatsächlich gehen *muss*; sie zeigt eine faire Empfehlung anhand der Historie. Die beiden Admins legen das Startdatum bei der Einrichtung fest; frühere Runden werden nicht stillschweigend angenommen. Für V1 wird pro lokalem Kalendertag höchstens ein Abend-Eintrag gespeichert.

## 4. Kernansichten und Interaktionen
### 4.1 Startseite: zuerst die Antwort
- Ganz oben groß und auf einen Blick: **„Nick ist dran“**, **„Bob ist dran“** oder **„?“**; dazu kurzer erklärender Satz, z. B. „Nick war bisher 2-mal seltener dabei“.
- Darunter eine spielerische, aber faire **Bilanz**: zwei klar beschriftete Balken oder ein Vergleichsindikator „Nick 8 · Bob 10“. Keine Wettbewerbspunkte, die die Gleichstandsregel verfälschen.
- Anzeige „Stand: heute, 19:42“ bzw. letzter erfolgreicher Datenabruf; gut sichtbarer Button **„Aktualisieren“**. Optional Pull-to-refresh als Ergänzung, nicht als Ersatz.
- Für Nick und Bob ist dies praktisch die gesamte Hauptnutzung: keine Bearbeitungsschaltflächen, keine überladene Navigation.

### 4.2 Schnellpflege für Gero und Ivonne
- Auf der Startseite prominente Aktion **„Hunderunde eintragen“** (nur Admins).
- Standarddatum ist **heute**, kann unkompliziert geändert werden.
- Vier große, eindeutig beschriftete Auswahlflächen: **Nick / Bob / Beide / Keiner**. Ein Tipp auf eine Option und **„Speichern“**; klare Bestätigung.
- Existiert bereits ein Eintrag für das Datum, wird er als **„Eintrag ändern“** geöffnet, nicht doppelt angelegt. Änderungen und Löschungen sind möglich; Löschen mit Bestätigung.
- Die letzten sieben Abende direkt zugänglich; vollständiger Verlauf nach Datum absteigend, mit gut lesbaren Personenkennzeichen.
- Speichern aktualisiert Bilanz und „Wer ist dran?“ unmittelbar; Fehler werden verständlich angezeigt, keine stillen Datenverluste.

### 4.3 Verlauf und Statistik
- Schlichte Wochen-/Monatsansicht mit Datum und Teilnahmeauswahl; keine komplizierte Kalenderverwaltung.
- Spielerisches Statistik-Element: zwei freundliche Fortschrittsbalken, Differenz und optional kleine visuelle Auszeichnung für **Ausgeglichenheit**, nicht für möglichst viele Einträge.
- Statistik zeigt stets den gewählten Zeitraum **explizit**; die Empfehlung „Wer ist dran?“ basiert dagegen immer auf dem gesamten Zeitraum seit Startdatum. Diese Unterscheidung muss sichtbar sein.

## 5. UX und visuelle Leitplanken
- **Mobile first, iPhone hochkant**, primär Einhandbedienung, große Touchflächen (Ziel mindestens 44 × 44 CSS-Pixel), gute Kontraste, lesbare Zahlen.
- Moderne, ruhige, hochwertige Consumer-App; klare Informationshierarchie, großzügige Abstände, sanfte Mikroanimationen mit `prefers-reduced-motion`.
- Markenname **4Pfamily**. Das **im Projektordner vorhandene Logo** ist verbindliche visuelle Referenz; keine neue Logo-Interpretation erzeugen.
- Drei Signaturfarben als Ausgangspunkt: tiefes Blau **#123A9C**, Weiß **#FFFFFF**, warmes Amber **#FFBF3F**. Amber gezielt für Hinweise und Highlights, nicht als großflächige Textfarbe auf Weiß; Kontraste prüfen. Ergänzende neutrale Oberflächenfarben sind zulässig.
- PWA mit geeignetem App-Icon, Splash-/Theme-Farbe und sicheren Abständen. Alle Texte, Fehlermeldungen und Datumsformate auf Deutsch; Zeitzone **Europe/Berlin**.
- Kein Login bei jedem Start, solange eine sichere Session besteht. Sichtbare Lade-, Offline- und Fehlerzustände.

## 6. Technik und Datenschutz
- Frontend: **React, TypeScript, Vite**, PWA; Hosting: **GitHub Pages**. Backend: **Supabase Auth + PostgreSQL**.
- Frontend enthält nur Supabase-Projekt-URL und **Publishable Key**. Keine Secret-/Service-Role-Keys oder OpenAI-Keys im Browser oder Repository.
- PostgreSQL **Row Level Security (RLS)**: nur vier freigegebene User-IDs dürfen lesen; nur Gero und Ivonne dürfen schreiben. Unbekannte, nicht angemeldete oder lediglich registrierte Nutzer dürfen nichts lesen.
- Ein gemeinsamer, serverseitiger Datenbestand; **„Aktualisieren“** ruft Daten neu ab und berechnet die Anzeige neu. Optional Realtime später, aber V1 darf nicht von Realtime abhängen.
- Änderungen konkurrierender Admins: eindeutiger Eintrag je Abenddatum, transaktionale Upserts und klare Konfliktbehandlung; keine stillen Duplikate. Zeitstempel `created_at`, `updated_at`, `updated_by`.
- Minimalmodell: `family_members` (auth_user_id, name, role, active), `evening_walks` (walk_date eindeutig, participation enum: nick/bob/both/none, updated_by, created_at, updated_at), `app_settings` (fairness_start_date). Datenbankmigrationen versionieren.
- Speicherung ausschließlich der für die Funktion nötigen Angaben; keine unnötigen persönlichen Profile oder Standortdaten. JSON-/CSV-Export für Admins und dokumentierte Wiederherstellung; Backups vor produktiven Schemaänderungen. Keine destruktiven Migrationen ohne ausdrückliche Freigabe.
- Keine OpenAI-Funktion in V1; spätere KI nur über authentifizierte Supabase Edge Functions mit serverseitigem Secret und Rate Limits.

## 7. Nicht Bestandteil von Version 1.0
Keine frei definierbaren Aufgaben, keine Aufgabenplanung oder Benachrichtigungen, keine Punkte/Belohnungssysteme, keine automatische Zuteilung, keine KI, keine Familienchat-Funktion, keine Schreibrechte für Nick oder Bob. Erweiterbarkeit bedeutet saubere Modulgrenzen, **nicht** ein komplexes Plugin-System.

## 8. Abnahmekriterien und Tests
1. Vier Accounts: Gero und Ivonne können Einträge erfassen, ändern und löschen; Nick und Bob können nur lesen. Unbekannte und nicht angemeldete Nutzer sehen keine Daten; direkte API-Schreibversuche der Leser scheitern nachweislich.
2. Für jeden Tag genau eine Auswahl aus Nick, Bob, Beide, Keiner; beim zweiten Speichern desselben Tages entsteht kein Duplikat.
3. Berechnung: Nick 3/Bob 5 → Nick; Nick 6/Bob 4 → Bob; 5/5 → „?“; 0/0 → „?“; „Beide“ und „Keiner“ verändern den Abstand nicht.
4. Rückdatierte Korrektur und Löschung aktualisieren Empfehlung und Statistik konsistent.
5. Nach einer Änderung durch Ivonne sieht Gero, Nick oder Bob nach **„Aktualisieren“** den neuen Stand auf einem anderen Gerät, ohne App-Neustart.
6. Bedienung auf iPhone-Hochformat: Empfehlung ohne Scrollen sichtbar, Admin-Eintrag in wenigen klaren Schritten, keine horizontalen Überläufe.
7. Vollständig deutsche UI, klare Offline-/Fehleranzeigen, Tests und Produktions-Build erfolgreich, keine Secrets in Build oder Repository.
8. Migrations- und Export-/Wiederherstellungstest mit vorhandenen Daten bestanden, bevor produktive Änderungen veröffentlicht werden.

## 9. Reihenfolge für Copilot
1. Datenmodell, Rollen, RLS und Sicherheitstests implementieren.
2. Berechnungslogik als reine, unit-testbare Funktion entwickeln; alle Gleichstands- und Korrekturfälle testen.
3. Mobile-first-Startseite für Leser und Schnellpflege für Admins umsetzen.
4. Verlauf, Statistik, Aktualisieren, Offline-/Fehlerzustände ergänzen.
5. PWA, E2E-Tests, Build, Deployment und Sicherheitsprüfung abschließen. Produktive Zugangsdaten nur durch sichere Konfiguration hinterlegen.

**Leitprinzip:** So wenig Funktion wie möglich, so viel Klarheit und Fairness wie nötig.
