import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const id = (n: number) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`
const [gero, nick, bob, ivonne, outsider, inactive] = [1, 2, 3, 4, 5, 6].map(id)

let db: PGlite
type State = { pet: Record<string, number | string> | null; my_acted_today: boolean; relationship: Record<string, number> | null; inventory: { item_type: string }[]; stories: { story_type: string; current_step: number; completed: boolean }[]; events: { event_type: string; event_data: Record<string, unknown> }[]; acted_today: unknown[] }

const as = async (user: string | null, role = 'authenticated') => {
  await db.exec(`reset role; set role ${role}`)
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [user ?? ''])
}
const clock = async (day: string) => { await db.exec('reset role'); await db.query('update test_clock set d = $1', [day]) }
const roll = async (value: number) => { await db.exec('reset role'); await db.query('update test_clock set roll = $1', [value]) }
const call = async (sql: string, params: unknown[] = []) => (await db.query<{ r: State }>(`select ${sql} as r`, params)).rows[0].r
const act = (pet: string, action: string) => call('public.perform_pet_action($1, $2)', [pet, action])
const petId = async () => (await db.query<{ id: string }>('select id from public.family_pets')).rows[0].id
const pet = async () => (await db.query<Record<string, number>>('select * from public.family_pets')).rows[0]
const rejects = async (promise: Promise<unknown>, message: string | RegExp) => { await expect(promise).rejects.toThrow(message) }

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
    create function public.is_active_member() returns boolean language sql stable security definer set search_path = '' as $$
      select exists (select 1 from public.family_members where auth_user_id = auth.uid() and active) $$;
    insert into auth.users values ${[gero, nick, bob, ivonne, outsider, inactive].map(u => `('${u}')`).join(',')};
    insert into public.family_members values
      ('${gero}','Gero','admin',true),('${nick}','Nick','reader',true),('${bob}','Bob','reader',true),('${ivonne}','Ivonne','admin',true),
      ('${inactive}','Ehemalig','reader',false);
    grant usage on schema public to authenticated;
  `)
  await db.exec(await readFile(new URL('../supabase/migrations/20261229150000_pet.sql', import.meta.url), 'utf8'))
  await db.exec(`
    create table test_clock (d date, roll double precision);
    insert into test_clock values ('2027-03-01', 0.9);
    create or replace function public.pet_today() returns date language sql stable set search_path = '' as $$ select d from public.test_clock $$;
    create or replace function public.pet_discovery_roll() returns double precision language sql stable set search_path = '' as $$ select roll from public.test_clock $$;
    grant select on test_clock to authenticated;
  `)
})
afterAll(async () => { await db.close() })

describe('4P Pet: Sicherheit', () => {
  it('weist anonyme, fremde und inaktive Nutzer ab', async () => {
    await as(null, 'anon')
    await rejects(call('public.pet_get_state()'), /permission denied/)
    await as(outsider)
    await rejects(call('public.pet_hatch($1)', ['Fluffy']), /not_authorized/)
    await as(inactive)
    await rejects(call('public.pet_get_state()'), /not_authorized/)
  })

  it('erzeugt bei gleichzeitigem Öffnen nur ein einziges Wesen', async () => {
    await as(gero)
    await rejects(call('public.pet_hatch($1)', ['   ']), /invalid_name/)
    await rejects(call('public.pet_hatch($1)', ['x'.repeat(25)]), /invalid_name/)
    await Promise.all([call('public.pet_hatch($1)', ['Fluffy']), call('public.pet_hatch($1)', ['Zweiter'])])
    await as(nick)
    const state = await call('public.pet_hatch($1)', ['Dritter'])
    expect((await db.query('select count(*)::int n from public.family_pets')).rows[0]).toEqual({ n: 1 })
    expect(state.pet).toMatchObject({ name: 'Fluffy', stage: 1, food: 75, affection: 75, energy: 75, curiosity: 75 })
  })

  it('verhindert direkte Schreibzugriffe und trennt Beziehungsdaten', async () => {
    await as(gero)
    await rejects(db.exec("update public.family_pets set food = 100"), /permission denied/)
    await rejects(db.exec("insert into public.pet_actions(pet_id,user_id,action_date,action_type) select id, auth.uid(), '2030-01-01', 'feed' from public.family_pets"), /permission denied/)
    await rejects(db.exec('delete from public.pet_inventory'), /permission denied/)
    await rejects(db.exec('select public.pet_process_days(id) from public.family_pets'), /permission denied/)
    await as(outsider)
    expect((await db.query('select * from public.family_pets')).rows).toHaveLength(0)
    await as(gero)
    expect((await db.query('select * from public.family_pets')).rows).toHaveLength(1)
  })

  it('ignoriert manipulierte Werte und lehnt ungültige Aktionen ab', async () => {
    await as(outsider)
    await rejects(act(await (async () => { await db.exec('reset role'); return petId() })(), 'feed'), /not_authorized/)
    await as(gero)
    const pid = await petId()
    await rejects(act(pid, 'food=100'), /invalid_action/)
    await rejects(act('00000000-0000-0000-0000-0000000000ff', 'feed'), /pet_not_found/)
    await rejects(call('public.perform_pet_action($1, $2)', [pid, null]), /invalid_action/)
  })
})

describe('4P Pet: tägliche Aktionen', () => {
  it('erlaubt pro Nutzer nur eine Aktion pro Tag, anderen aber ihre eigene', async () => {
    await as(gero)
    const pid = await petId()
    const first = await act(pid, 'feed')
    expect(first.pet).toMatchObject({ food: 100, affection: 80, comfort_score: 1, active_days: 1 })
    expect(first.my_acted_today).toBe(true)
    await rejects(act(pid, 'cuddle'), /already_acted_today/)
    await rejects(Promise.all([act(pid, 'rest'), act(pid, 'play')]), /already_acted_today/)
    await as(nick)
    const second = await act(pid, 'cuddle')
    expect(second.pet).toMatchObject({ affection: 100, energy: 80, trust_score: 1, active_days: 1 })
    expect(second.acted_today).toHaveLength(2)
    expect((await db.query('select count(*)::int n from public.pet_actions')).rows[0]).toEqual({ n: 2 })
  })

  it('begrenzt Werte auf 100 und führt Beziehungen privat', async () => {
    await as(bob)
    const pid = await petId()
    const state = await act(pid, 'rest')
    expect(state.pet).toMatchObject({ energy: 100, food: 100 })
    expect(state.relationship).toMatchObject({ active_days: 1, rest_count: 1, relationship_level: 1 })
    expect((await db.query('select user_id from public.pet_relationships')).rows).toEqual([{ user_id: bob }])
  })
})

describe('4P Pet: Tageswechsel, Pflege und Entwicklung', () => {
  it('wendet Werteverlust und automatische Pflege an, ohne aktive Tage zu zählen', async () => {
    await clock('2027-03-02')
    await as(gero)
    const before = await pet()
    const state = await call('public.pet_get_state()')
    // gestern: 3 von 4 Mitgliedern aktiv, Verlust 8 je Bedürfnis; die eine Auto-Pflege greift nicht, da alle Werte über 60 liegen
    expect(state.pet).toMatchObject({ food: 92, affection: 92, energy: 92, curiosity: 67 })
    expect(before.active_days).toBe(1)
    expect(state.pet).toMatchObject({ active_days: 1, adventure_score: 0 })
    expect(state.events.find(e => e.event_type === 'auto_care')?.event_data).toMatchObject({ missing: 1, applied: 0 })
    expect(await call('public.pet_get_state()')).toMatchObject({ pet: { curiosity: 67, version: state.pet!.version } })
  })

  it('lässt Werte nie unter 20 fallen und deckelt Auto-Pflege bei 60', async () => {
    await clock('2027-04-20')
    await as(gero)
    const state = await call('public.pet_get_state()')
    expect([state.pet!.food, state.pet!.affection, state.pet!.energy, state.pet!.curiosity].every(v => Number(v) >= 20 && Number(v) <= 60)).toBe(true)
    expect(Math.max(...['food', 'affection', 'energy', 'curiosity'].map(k => Number(state.pet![k])))).toBeLessThanOrEqual(60)
    await clock('2030-01-01')
    const much = await call('public.pet_get_state()')
    expect(Number(much.pet!.food)).toBeGreaterThanOrEqual(20)
    expect(much.pet!.stage).toBe(1)
  })

  it('wählt bei Gleichstand Nahrung, Energie, Zuneigung, Neugier', async () => {
    await db.exec('reset role')
    await db.exec(`update public.family_pets set food=30, energy=30, affection=30, curiosity=30, last_daily_update='2030-01-01'`)
    await db.exec(`delete from public.pet_events where event_type='auto_care'`)
    await clock('2030-01-02')
    await as(gero)
    // 4 Mitglieder fehlen: -8 auf 22 ... dann je +10 reihum, bis alle über 60? nein: 4 Einheiten
    const state = await call('public.pet_get_state()')
    expect(state.pet).toMatchObject({ food: 32, energy: 32, affection: 32, curiosity: 32 })
  })

  it('schaltet Entwicklungsstufen nur bei Alter und aktiven Tagen frei', async () => {
    await db.exec('reset role')
    await db.exec(`update public.family_pets set created_on='2031-01-01', last_daily_update='2031-01-01', active_days=3, stage=1`)
    await clock('2031-01-07')
    await as(nick)
    const pid = await petId()
    let s = await act(pid, 'rest') // Tag 7, aktive Tage = 4 → Stufe 2
    expect(s.pet).toMatchObject({ stage: 2, active_days: 4 })
    expect(s.events.some(e => e.event_type === 'stage_up' && e.event_data.stage === 2)).toBe(true)

    await db.exec('reset role')
    await db.exec(`update public.family_pets set active_days=2`)
    await db.exec(`delete from public.pet_actions where action_date >= '2031-01-07'`)
    await db.exec(`update public.family_pets set stage=1, last_daily_update='2031-01-07'`)
    await clock('2031-01-08')
    s = await act(pid, 'rest') // Tag 8, aktive Tage nur 3 → bleibt Stufe 1
    expect(s.pet).toMatchObject({ stage: 1, active_days: 3 })

    await db.exec('reset role')
    await db.exec(`update public.family_pets set active_days=49, stage=4, last_daily_update='2031-04-01'`)
    await clock('2031-04-01') // Tag 91
    s = await act(pid, 'cuddle')
    expect(s.pet).toMatchObject({ stage: 5, active_days: 50 })
  })

  it('verarbeitet Zeitumstellungen als volle Kalendertage', async () => {
    await db.exec('reset role')
    await db.exec(`update public.family_pets set last_daily_update='2027-03-27', food=80, affection=80, energy=80, curiosity=80`)
    await db.exec(`delete from public.pet_actions; delete from public.pet_events`)
    await clock('2027-03-29')
    await as(gero)
    const state = await call('public.pet_get_state()')
    // 27.→28. (Sommerzeit) und 28.→29.: zwei Tage Verlust, je 4 fehlende Aktionen
    expect(state.events.filter(e => e.event_type === 'auto_care')).toHaveLength(2)
  })

  it('berechnet das Berliner Datum der echten Funktion um Mitternacht und Zeitumstellung', async () => {
    const real = new PGlite()
    await real.exec(await readFile(new URL('../supabase/migrations/20261229150000_pet.sql', import.meta.url), 'utf8').then(s => s.slice(s.indexOf('create function public.pet_today()'), s.indexOf('create function public.pet_discovery_roll()'))))
    const day = async (iso: string) => (await real.query<{ d: string }>(`select ((${'$1'}::timestamptz) at time zone 'Europe/Berlin')::date::text d`, [iso])).rows[0].d
    expect(await day('2027-01-18T23:30:00Z')).toBe('2027-01-19')
    expect(await day('2027-03-27T22:59:00Z')).toBe('2027-03-27')
    expect(await day('2027-03-27T23:00:00Z')).toBe('2027-03-28')
    expect(await day('2027-10-30T21:59:00Z')).toBe('2027-10-30')
    expect(await day('2027-10-30T22:00:00Z')).toBe('2027-10-31')
    expect(await day('2027-10-31T22:59:00Z')).toBe('2027-10-31')
    expect(await day('2027-10-31T23:00:00Z')).toBe('2027-11-01')
    await real.close()
  })
})

describe('4P Pet: Beziehungen, Entdeckungen und Geschichten', () => {
  it('speichert Entdeckungen, startet Geschichten und lässt Pausen zu', async () => {
    await db.exec('reset role')
    await db.exec(`update public.family_pets set last_daily_update='2040-01-01', food=80, affection=80, energy=80, curiosity=80`)
    await db.exec(`delete from public.pet_actions; delete from public.pet_events; delete from public.pet_inventory; delete from public.pet_stories`)
    await clock('2040-01-01')
    await roll(0.1)
    await db.exec(`create or replace function public.pet_discovery_roll() returns double precision language sql stable set search_path = '' as $$ select roll from public.test_clock $$`)
    await as(gero)
    const pid = await petId()
    let s = await act(pid, 'play')
    expect(s.inventory).toHaveLength(1)
    expect(s.pet).toMatchObject({ adventure_score: 1 })
    expect(s.events.some(e => e.event_type === 'discovery')).toBe(true)

    await db.exec('reset role')
    await db.exec(`update public.pet_inventory set item_type='leuchtender_stein'`)
    await db.exec('delete from public.pet_stories')
    await db.exec(`insert into public.pet_stories(pet_id, story_type, last_progress_at) select id, 'stein', '2040-01-01T10:00:00Z' from public.family_pets`)
    const steps: number[] = []
    for (const day of ['2040-01-05', '2040-02-20', '2040-03-01']) { // Pausen zwischen den Tagen
      await clock(day)
      await as(nick)
      s = await act(pid, 'rest')
      steps.push(s.stories[0].current_step)
      await as(bob)
      await act(pid, 'rest')
    }
    expect(steps).toEqual([2, 3, 4])
    expect(s.stories[0].completed).toBe(true)
    expect(s.inventory.some(i => i.item_type === 'story_stein')).toBe(true)
  })

  it('vermeidet Doppelte, solange Unbekanntes übrig ist', async () => {
    await db.exec('reset role')
    await db.exec(`delete from public.pet_actions; delete from public.pet_inventory; delete from public.pet_stories`)
    const pid = await petId()
    const found = new Set<string>()
    for (let i = 0; i < 15; i++) {
      await clock(`2041-02-${String(i + 1).padStart(2, '0')}`)
      await as(gero)
      const s = await act(pid, 'play')
      for (const item of s.inventory) found.add(item.item_type)
    }
    expect([...found].filter(i => !i.startsWith('story_'))).toHaveLength(15)
  })

  it('steigert Beziehungsstufen ausschließlich und nie rückwärts', async () => {
    await db.exec('reset role')
    await db.exec(`delete from public.pet_actions; update public.pet_relationships set active_days=4, relationship_level=2 where user_id='${ivonne}'`)
    await db.exec(`insert into public.pet_relationships(pet_id,user_id,active_days,relationship_level) select id, '${ivonne}', 4, 2 from public.family_pets on conflict do nothing`)
    await clock('2042-01-01')
    await as(ivonne)
    const pid = await petId()
    const s = await act(pid, 'cuddle')
    expect(s.relationship).toMatchObject({ active_days: 5, relationship_level: 2, cuddle_count: 1 })
    await db.exec('reset role')
    expect(await db.query("select public.pet_relationship_level(75) a, public.pet_relationship_level(35) b, public.pet_relationship_level(15) c, public.pet_relationship_level(0) d")).toMatchObject({ rows: [{ a: 5, b: 4, c: 3, d: 0 }] })
  })
})



