import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const member = '00000000-0000-0000-0000-000000000001'
const other = '00000000-0000-0000-0000-000000000002'
const dish = '10000000-0000-0000-0000-000000000001'
const suggestion = '20000000-0000-0000-0000-000000000001'

describe('Essenstipp-Datenbank in isoliertem PostgreSQL', () => {
  let db: PGlite

  beforeAll(async () => {
    db = new PGlite()
    await db.exec(`
      create role anon;
      create role authenticated;
      create role service_role;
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
      create table public.dishes (
        id uuid primary key default gen_random_uuid(), name text not null,
        description text not null default '', created_by uuid not null references auth.users(id)
      );
      create table public.dish_ratings (
        dish_id uuid not null references public.dishes(id), user_id uuid not null references auth.users(id),
        rating smallint not null, primary key (dish_id, user_id)
      );
      insert into auth.users values ('${member}'), ('${other}');
      insert into public.family_members values ('${member}', true);
      insert into public.dishes(id, name, created_by) values ('${dish}', 'Pizza', '${member}');
      insert into public.dish_ratings values ('${dish}', '${member}', 0), ('${dish}', '${other}', 5);
    `)
    const base = await readFile(new URL('../supabase/migrations/20260106000000_food_suggestions.sql', import.meta.url), 'utf8')
    const guard = await readFile(new URL('../supabase/migrations/20261227155938_food_suggestion_generation_guard.sql', import.meta.url), 'utf8')
    await db.exec(base)
    await db.exec(guard)
  }, 30000)

  afterAll(async () => { await db?.close() })

  it('erlaubt die Reservierung nur serverseitig und höchstens einmal am Tag', async () => {
    await db.exec('set role anon')
    await expect(db.query('select public.reserve_food_suggestion_generation()')).rejects.toThrow()
    await db.exec('reset role')
    await db.exec('set role authenticated')
    await expect(db.query('select public.reserve_food_suggestion_generation()')).rejects.toThrow()
    await db.exec('reset role; set role service_role')
    await expect(db.query('select * from public.food_suggestion_generation_attempts')).rejects.toThrow()
    const attempts = await Promise.all(Array.from({ length: 10 }, () =>
      db.query<{ reserved: boolean }>('select public.reserve_food_suggestion_generation() as reserved')
    ))
    expect(attempts.filter(result => result.rows[0].reserved)).toHaveLength(1)
    await db.exec('reset role')
  })

  it('liefert korrekte Durchschnittswerte und prüft Namen über alle Gerichte', async () => {
    await db.exec('set role authenticated')
    await expect(db.query('select * from public.food_suggestion_rating_context()')).rejects.toThrow()
    await db.exec('reset role; set role service_role')
    const context = await db.query<{ name: string; average_rating: string; rating_count: number }>('select * from public.food_suggestion_rating_context()')
    expect(context.rows).toEqual([{ name: 'Pizza', average_rating: '2.5', rating_count: 2 }])
    const exists = await db.query<{ found: boolean }>("select public.food_suggestion_name_exists(' PIZZA ') as found")
    expect(exists.rows[0].found).toBe(true)
    await db.exec('reset role')
  })

  it('schützt Vorschläge und persönliche Ausblendungen vor fremden Benutzern', async () => {
    await db.exec(`
      insert into public.food_suggestions(id, suggestion_date, dish_name, reason)
      values ('${suggestion}', current_date, 'Pasta', 'Passt gut');
      set role anon;
    `)
    await expect(db.query('select id from public.food_suggestions')).rejects.toThrow()
    await db.exec(`
      reset role;
      set role authenticated;
      select set_config('request.jwt.claim.sub', '${other}', false);
    `)
    expect((await db.query('select id from public.food_suggestions')).rows).toHaveLength(0)
    await expect(db.query(`insert into public.food_suggestion_dismissals(suggestion_id,user_id) values ('${suggestion}','${other}')`)).rejects.toThrow()
    await expect(db.query(`select public.accept_food_suggestion('${suggestion}')`)).rejects.toThrow()
    await db.exec(`select set_config('request.jwt.claim.sub', '${member}', false)`)
    expect((await db.query('select id from public.food_suggestions')).rows).toHaveLength(1)
    await db.query(`insert into public.food_suggestion_dismissals(suggestion_id,user_id) values ('${suggestion}','${member}')`)
    await expect(db.query(`insert into public.food_suggestion_dismissals(suggestion_id,user_id) values ('${suggestion}','${other}')`)).rejects.toThrow()
    await db.exec('reset role')
  })

  it('übernimmt einen Vorschlag nur einmal und erlaubt späteres Löschen des Gerichts', async () => {
    await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${member}', false)`)
    const results = await Promise.all(Array.from({ length: 5 }, () =>
      db.query<{ id: string }>(`select public.accept_food_suggestion('${suggestion}') as id`)
    ))
    const acceptedId = results[0].rows[0].id
    expect(results.every(result => result.rows[0].id === acceptedId)).toBe(true)
    await db.exec('reset role')
    expect((await db.query("select id from public.dishes where name = 'Pasta'")).rows).toHaveLength(1)
    await db.query('delete from public.dishes where id = $1', [acceptedId])
    expect((await db.query<{ accepted_dish_id: string | null }>(`select accepted_dish_id from public.food_suggestions where id = '${suggestion}'`)).rows[0].accepted_dish_id).toBeNull()
  })
})
