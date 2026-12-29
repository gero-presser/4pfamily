-- Erweitert die erlaubten Termintypen um 'Übungstag'. Rein additiv, bestehende Daten bleiben gültig.
alter table public.school_events drop constraint if exists school_events_event_type_check;
alter table public.school_events add constraint school_events_event_type_check check (event_type in ('Arbeit', 'Test', 'Übungstag'));
