import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { berlinToday, daysUntil, formatDaysUntil, filterSchoolEvents, formatSchoolCount, formatSchoolDate, schoolSubjects, validateSchoolInput, type SchoolEvent } from './school'

const id = (n: number) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`
const [gero, ivonne, nick, bob, outsider] = [1, 2, 3, 4, 5].map(id)

describe('Schule: Datumslogik', () => {
  it('berechnet das Berliner Datum auch rund um Mitternacht und Zeitumstellung', () => {
    expect(berlinToday(new Date('2027-01-18T23:30:00Z'))).toBe('2027-01-19')
    expect(berlinToday(new Date('2027-06-18T22:30:00Z'))).toBe('2027-06-19')
    expect(berlinToday(new Date('2027-03-28T00:30:00Z'))).toBe('2027-03-28')
    expect(berlinToday(new Date('2027-10-30T21:30:00Z'))).toBe('2027-10-30')
    expect(berlinToday(new Date('2027-10-31T22:59:00Z'))).toBe('2027-10-31')
    expect(berlinToday(new Date('2027-10-31T23:00:00Z'))).toBe('2027-11-01')
  })
  it('berechnet Tage bis zum Termin', () => {
    expect([daysUntil('2027-03-27','2027-03-27'), daysUntil('2027-03-27','2027-03-28'), daysUntil('2027-03-27','2027-04-06')]).toEqual([0, 1, 10])
    expect([formatDaysUntil(0), formatDaysUntil(1), formatDaysUntil(5)]).toEqual(['Heute', 'Morgen', 'in 5 Tagen'])
  })
  it('formatiert mit Wochentag', () => expect(formatSchoolDate('2027-01-19')).toBe('Di, 19.01.2027'))
  it('sortiert Fächer alphabetisch und formatiert die Terminanzahl', () => {
    expect([...schoolSubjects]).toEqual([...schoolSubjects].sort((a, b) => a.localeCompare(b, 'de')))
    expect(schoolSubjects[0]).toBe('Biologie')
    expect([formatSchoolCount(0), formatSchoolCount(1), formatSchoolCount(3)]).toEqual(['0 Termine', '1 Termin', '3 Termine'])
  })
  it('trennt anstehend und Archiv, filtert und sortiert', () => {
    const e = (n: number, date: string, child: string, subject = 'Mathematik'): SchoolEvent => ({ id: String(n), child_id: child, event_type: 'Test', subject, event_date: date, note: null })
    const list = [e(1, '2027-01-20', nick), e(2, '2027-01-19', bob, 'Deutsch'), e(3, '2027-01-18', nick), e(4, '2027-01-17', nick), e(5, '2027-01-21', nick)]
    const base = { today: '2027-01-19', childId: 'all', subject: 'all' }
    expect(filterSchoolEvents(list, { ...base, view: 'upcoming' }).map(x => x.id)).toEqual(['2', '1', '5'])
    expect(filterSchoolEvents(list, { ...base, view: 'archive' }).map(x => x.id)).toEqual(['3', '4'])
    expect(filterSchoolEvents(list, { ...base, view: 'upcoming', childId: nick, subject: 'Mathematik' }).map(x => x.id)).toEqual(['1', '5'])
  })
  it('validiert Pflichtfelder', () => {
    expect(validateSchoolInput({})).toMatch(/Kind/)
    expect(validateSchoolInput({ child_id: 'a', event_type: 'Test', subject: 'Kunst', event_date: '2027-01-01' })).toBe('')
    expect(validateSchoolInput({ child_id: 'a', event_type: 'Test', subject: '', event_date: '2027-01-01' })).toMatch(/Schulfach/)
  })
})

describe('Schule: Datenbankrechte', () => {
  let db: PGlite
  const as = async (user: string) => {
    await db.exec('reset role; set role authenticated')
    await db.query("select set_config('request.jwt.claim.sub', $1, false)", [user])
  }
  const insert = (child: string, date: string, subject = 'Mathematik') => db.query<{ id: string }>("insert into public.school_events(child_id,event_type,subject,event_date) values ($1,'Test',$2,$3) returning id", [child, subject, date])
  const ids = async () => (await db.query<{ subject: string }>('select subject from public.school_events order by event_date')).rows.map(r => r.subject)

  beforeAll(async () => {
    db = new PGlite()
    await db.exec(`
      create role anon; create role authenticated;
      create schema auth;
      create table auth.users (id uuid primary key);
      create function auth.uid() returns uuid language sql stable as $$
        select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
      grant usage on schema auth to authenticated;
      grant execute on function auth.uid() to authenticated;
      create table public.family_members (auth_user_id uuid primary key, name text, role text, active boolean not null);
      create function public.is_admin() returns boolean language sql stable security definer set search_path = '' as $$
        select exists (select 1 from public.family_members where auth_user_id = auth.uid() and active and role = 'admin') $$;
      insert into auth.users values ${[gero, ivonne, nick, bob, outsider].map(u => `('${u}')`).join(',')};
      insert into public.family_members values
        ('${gero}','Gero','admin',true),('${ivonne}','Ivonne','admin',true),
        ('${nick}','Nick','reader',true),('${bob}','Bob','reader',true);
    `)
    await db.exec(await readFile(new URL('../supabase/migrations/20261229100000_school_events.sql', import.meta.url), 'utf8'))
    await db.exec(await readFile(new URL('../supabase/migrations/20261229130000_school_event_type_uebungstag.sql', import.meta.url), 'utf8'))
    await db.exec(`
      insert into public.school_events(child_id,event_type,subject,event_date) values
        ('${nick}','Arbeit','NickAlt',public.school_today() - 1),
        ('${nick}','Arbeit','NickHeute',public.school_today()),
        ('${nick}','Test','NickMorgen',public.school_today() + 1),
        ('${bob}','Test','BobAlt',public.school_today() - 1),
        ('${bob}','Test','BobHeute',public.school_today())
    `)
  }, 30000)
  afterAll(async () => { await db?.close() })

  it('Eltern sehen alle Termine inklusive Archiv und dürfen anlegen, ändern, löschen', async () => {
    for (const parent of [gero, ivonne]) {
      await as(parent)
      expect(await ids()).toHaveLength(5)
      const { rows } = await insert(bob, '2020-01-01', 'Elternanlage')
      await db.query("update public.school_events set subject='Geaendert', child_id=$2 where id=$1", [rows[0].id, nick])
      await db.query('delete from public.school_events where id=$1', [rows[0].id])
      await expect(insert(outsider, '2030-01-01')).rejects.toThrow()
      await expect(insert(gero, '2030-01-01')).rejects.toThrow()
    }
  })

  it('erlaubt den Typ Übungstag und lehnt unbekannte Typen ab', async () => {
    await as(gero)
    await db.query("insert into public.school_events(child_id,event_type,subject,event_date) values ($1,'Übungstag','Übung','2030-01-01')", [nick])
    await expect(db.query("insert into public.school_events(child_id,event_type,subject,event_date) values ($1,'Quiz','X','2030-01-01')", [nick])).rejects.toThrow()
    await db.query("delete from public.school_events where subject='Übung'")
  })

  it('Kinder sehen nur eigene, nicht vergangene Termine', async () => {
    await as(nick)
    expect(await ids()).toEqual(['NickHeute', 'NickMorgen'])
    await as(bob)
    expect(await ids()).toEqual(['BobHeute'])
  })

  it('Kinder verwalten eigene Termine, aber keine fremden oder vergangenen', async () => {
    await as(nick)
    const { rows } = await insert(nick, '2030-01-01', 'Eigen')
    await db.query("update public.school_events set subject='Eigen2' where id=$1", [rows[0].id])
    await expect(db.query("update public.school_events set child_id=$1 where id=$2", [bob, rows[0].id])).rejects.toThrow()
    await expect(insert(bob, '2030-01-01')).rejects.toThrow()
    await expect(insert(nick, '2000-01-01')).rejects.toThrow()
    expect((await db.query("update public.school_events set subject='X' where subject like 'Bob%' returning id")).rows).toHaveLength(0)
    expect((await db.query("update public.school_events set subject='X' where subject='NickAlt' returning id")).rows).toHaveLength(0)
    expect((await db.query("delete from public.school_events where subject like 'Bob%' returning id")).rows).toHaveLength(0)
    expect((await db.query("delete from public.school_events where subject='NickAlt' returning id")).rows).toHaveLength(0)
    expect((await db.query('delete from public.school_events where id=$1 returning id', [rows[0].id])).rows).toHaveLength(1)
  })

  it('verweigert Gast und Fremde', async () => {
    await db.exec('reset role; set role anon')
    await expect(db.query('select * from public.school_events')).rejects.toThrow()
    await as(outsider)
    expect(await ids()).toHaveLength(0)
    await expect(insert(outsider, '2030-01-01')).rejects.toThrow()
  })

  it('pflegt updated_at automatisch', async () => {
    await db.exec('reset role')
    const before = (await db.query<{ updated_at: string }>("select updated_at from public.school_events where subject='NickHeute'")).rows[0].updated_at
    await new Promise(r => setTimeout(r, 20))
    await db.exec("update public.school_events set note='x' where subject='NickHeute'")
    const after = (await db.query<{ updated_at: string }>("select updated_at from public.school_events where subject='NickHeute'")).rows[0].updated_at
    expect(new Date(after).getTime()).toBeGreaterThan(new Date(before).getTime())
  })
})


