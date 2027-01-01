import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const gero = '00000000-0000-0000-0000-000000000001'
const nick = '00000000-0000-0000-0000-000000000003'

describe('Journal', () => {
  let db: PGlite

  beforeAll(async () => {
    db = new PGlite()
    await db.exec(`
      create role anon; create role authenticated; create schema auth;
      create table auth.users (id uuid primary key);
      create function auth.uid() returns uuid language sql stable as $$
        select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
      grant usage on schema auth to authenticated;
      grant execute on function auth.uid() to authenticated;
      create table public.family_members (auth_user_id uuid primary key, name text not null, role text not null, active boolean not null);
      create function public.is_admin() returns boolean language sql stable security definer set search_path = '' as $$
        select exists (select 1 from public.family_members where auth_user_id = auth.uid() and active and role = 'admin') $$;
      create table public.todos (id uuid primary key default gen_random_uuid(), title text, description text default '', assignee text, due_date date, status text default 'open');
      create table public.wishes (id uuid primary key default gen_random_uuid(), category text, wish text, archived_at timestamptz);
      create table public.dishes (id uuid primary key default gen_random_uuid(), name text);
      create table public.dish_ratings (dish_id uuid, rating smallint);
      create table public.evening_walks (walk_date date, participation text);
      create table public.school_events (child_id uuid, event_type text, subject text, event_date date);
      create table public.pet_actions (action_type text);
      grant all on public.todos to authenticated;
      insert into auth.users(id) values ('${gero}'), ('${nick}');
      insert into public.family_members values ('${gero}', 'Gero', 'admin', true), ('${nick}', 'Nick', 'reader', true);
    `)
    await db.exec(await readFile(new URL('../supabase/migrations/20270101000000_journal.sql', import.meta.url), 'utf8'))
  }, 30000)

  afterAll(async () => { await db?.close() })

  it('protokolliert Anlegen und Abschließen, nur Eltern dürfen lesen', async () => {
    await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${gero}', false)`)
    await db.exec("insert into public.todos(title, assignee, due_date) values ('Straße fegen', 'Bob', '2099-01-01'), ('Straße fegen', 'Nick', '2099-01-01')")
    await db.exec("update public.todos set status = 'done' where assignee = 'Bob'")
    const rows = (await db.query<{ actor_name: string; message: string }>('select actor_name, message from public.journal_entries order by created_at, message')).rows
    expect(rows.map(r => r.message)).toEqual(expect.arrayContaining([
      'hat die Aufgabe „Straße fegen“ für Bob angelegt.',
      'hat die Aufgabe „Straße fegen“ für Nick angelegt.',
      'hat die Aufgabe „Straße fegen“ (Bob) abgeschlossen.'
    ]))
    expect(rows.every(r => r.actor_name === 'Gero')).toBe(true)

    await db.exec(`select set_config('request.jwt.claim.sub', '${nick}', false)`)
    expect((await db.query('select id from public.journal_entries')).rows).toHaveLength(0)
    await expect(db.query("insert into public.journal_entries(actor_name, module, message) values ('x','To Do','y')")).rejects.toThrow()
  })
})
