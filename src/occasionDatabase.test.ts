import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const members = [1, 2, 3, 4].map(number => `00000000-0000-0000-0000-${String(number).padStart(12, '0')}`)
const outsider = '00000000-0000-0000-0000-000000000005'
const inactive = '00000000-0000-0000-0000-000000000006'

describe('Terminhinweise: Datenbankrechte', () => {
  let db: PGlite
  beforeAll(async () => {
    db = new PGlite()
    await db.exec(`
      create role anon;
      create role authenticated;
      create role service_role bypassrls;
      create schema auth;
      create table auth.users (id uuid primary key);
      create function auth.uid() returns uuid language sql stable as $$
        select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
      $$;
      grant usage on schema auth to authenticated;
      grant execute on function auth.uid() to authenticated;
      create table public.family_members (auth_user_id uuid primary key, active boolean not null);
      create function public.is_active_member() returns boolean language sql stable security definer
      set search_path = '' as $$
        select exists (select 1 from public.family_members where auth_user_id = auth.uid() and active)
      $$;
      insert into auth.users values ${[...members, outsider, inactive].map(id => `('${id}')`).join(',')};
      insert into public.family_members values ${members.map(id => `('${id}', true)`).join(',')}, ('${inactive}', false);
    `)
    await db.exec(await readFile(new URL('../supabase/migrations/20261228110540_special_occasions.sql', import.meta.url), 'utf8'))
    await db.exec("insert into public.special_annual_events (label,month,day,category,lead_days) values ('Familientag',1,4,'family',10)")
  }, 30000)
  afterAll(async () => { await db?.close() })

  it('verweigert Gast, fremdem und inaktivem Konto Daten und interne Funktionen', async () => {
    await db.exec('set role anon')
    await expect(db.query('select * from public.special_annual_events')).rejects.toThrow()
    await expect(db.query('select * from public.calendar_nrw_cache')).rejects.toThrow()
    await db.exec('reset role; set role authenticated')
    for (const id of [outsider, inactive]) {
      await db.query("select set_config('request.jwt.claim.sub', $1, false)", [id])
      expect((await db.query('select * from public.special_annual_events')).rows).toHaveLength(0)
      expect((await db.query('select * from public.special_event_dismissals')).rows).toHaveLength(0)
      await expect(db.query('insert into public.special_event_dismissals(user_id,event_key,event_date) values ($1,$2,$3)', [id, 'x', '2027-01-01'])).rejects.toThrow()
    }
    await expect(db.query('select public.reserve_calendar_nrw_refresh()')).rejects.toThrow()
    await expect(db.query('select * from public.calendar_nrw_cache')).rejects.toThrow()
    await db.exec('reset role')
  })

  it('erlaubt allen Mitgliedern das Lesen, aber nicht das Verändern der gemeinsamen Ereignisse', async () => {
    await db.exec('set role authenticated')
    for (const id of members) {
      await db.query("select set_config('request.jwt.claim.sub', $1, false)", [id])
      expect((await db.query('select * from public.special_annual_events')).rows).toHaveLength(4)
      await expect(db.query("update public.special_annual_events set label='Andere'")).rejects.toThrow()
    }
    await db.exec('reset role')
  })

  it('trennt persönliche Ausblendungen einschließlich Jahresvorkommnis', async () => {
    await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${members[0]}', false)`)
    await db.query("insert into public.special_event_dismissals(user_id,event_key,event_date) values ($1,'annual:x','2027-01-04')", [members[0]])
    await db.query("insert into public.special_event_dismissals(user_id,event_key,event_date) values ($1,'annual:x','2028-01-04')", [members[0]])
    await expect(db.query("insert into public.special_event_dismissals(user_id,event_key,event_date) values ($1,'annual:x','2027-01-04')", [members[1]])).rejects.toThrow()
    await db.query("select set_config('request.jwt.claim.sub', $1, false)", [members[1]])
    expect((await db.query('select * from public.special_event_dismissals')).rows).toHaveLength(0)
    await db.exec('reset role')
  })

  it('reserviert Kalenderaktualisierungen serverseitig nur einmal', async () => {
    await db.exec('set role service_role')
    expect((await db.query<{ reserved: boolean }>('select public.reserve_calendar_nrw_refresh() as reserved')).rows[0].reserved).toBe(true)
    expect((await db.query<{ reserved: boolean }>('select public.reserve_calendar_nrw_refresh() as reserved')).rows[0].reserved).toBe(false)
    await db.exec('reset role')
  })
})
