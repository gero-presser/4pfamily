import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'

const users = {
  Gero: '00000000-0000-0000-0000-000000000001',
  Ivonne: '00000000-0000-0000-0000-000000000002',
  Nick: '00000000-0000-0000-0000-000000000003',
  Bob: '00000000-0000-0000-0000-000000000004',
  outsider: '00000000-0000-0000-0000-000000000005'
}

describe('To Do-Zuweisung und Leserechte', () => {
  let db: PGlite

  beforeAll(async () => {
    db = new PGlite()
    await db.exec(`
      create role anon;
      create role authenticated;
      create schema auth;
      create table auth.users (id uuid primary key);
      create function auth.uid() returns uuid language sql stable as $$
        select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
      $$;
      grant usage on schema auth to authenticated;
      grant execute on function auth.uid() to authenticated;
      create table public.family_members (
        auth_user_id uuid primary key references auth.users(id),
        name text unique not null, role text not null, active boolean not null
      );
      alter table public.family_members enable row level security;
      grant select on public.family_members to authenticated;
      create policy "own member" on public.family_members for select to authenticated
        using (auth_user_id = auth.uid() and active);
      create function public.is_active_member() returns boolean language sql stable security definer
      set search_path = '' as $$
        select exists (select 1 from public.family_members where auth_user_id = auth.uid() and active)
      $$;
      create function public.is_admin() returns boolean language sql stable security definer
      set search_path = '' as $$
        select exists (select 1 from public.family_members where auth_user_id = auth.uid() and active and role = 'admin')
      $$;
      insert into auth.users(id) values
        ('${users.Gero}'), ('${users.Ivonne}'), ('${users.Nick}'), ('${users.Bob}'), ('${users.outsider}');
      insert into public.family_members(auth_user_id, name, role, active) values
        ('${users.Gero}', 'Gero', 'admin', true), ('${users.Ivonne}', 'Ivonne', 'admin', true),
        ('${users.Nick}', 'Nick', 'reader', true), ('${users.Bob}', 'Bob', 'reader', true);
    `)
    for (const migration of [
      '20260102000000_family_modules.sql',
      '20260104000000_admin_edit_functions.sql',
      '20261228101605_todos_family_assignees.sql'
    ]) {
      await db.exec(await readFile(new URL(`../supabase/migrations/${migration}`, import.meta.url), 'utf8'))
    }
    await db.exec(`
      insert into public.todos (title, assignee, due_date, created_by)
      values ('Gero-Test', 'Gero', '2099-01-01', '${users.Gero}'),
        ('Ivonne-Test', 'Ivonne', '2099-01-01', '${users.Gero}'),
        ('Nick-Test', 'Nick', '2099-01-01', '${users.Gero}'),
        ('Bob-Test', 'Bob', '2099-01-01', '${users.Gero}');
    `)
  }, 30000)

  afterAll(async () => { await db?.close() })
  beforeEach(async () => { await db.exec('begin') })
  afterEach(async () => { await db.exec('rollback') })

  async function signIn(id: string) {
    await db.exec('set local role authenticated')
    await db.query("select set_config('request.jwt.claim.sub', $1, true)", [id])
  }

  it('lässt beide Eltern alle Aufgaben sehen und für beide Eltern erfassen oder zuweisen', async () => {
    for (const parent of [users.Gero, users.Ivonne]) {
      await signIn(parent)
      expect((await db.query('select id from public.todos')).rows).toHaveLength(4)
      for (const assignee of ['Gero', 'Ivonne']) {
        await db.query(
          "insert into public.todos(title, assignee, due_date, created_by) values ($1, $2, '2099-01-01', $3)",
          ['Neue Aufgabe', assignee, parent]
        )
      }
      const task = await db.query<{ id: string }>("select id from public.todos where title = 'Nick-Test'")
      await db.query("select public.edit_todo($1, 'Geändert', '', 'Ivonne', '2099-01-01')", [task.rows[0].id])
      expect((await db.query<{ assignee: string }>("select assignee from public.todos where title = 'Geändert'")).rows[0].assignee).toBe('Ivonne')
      await db.exec('rollback; begin')
    }
  })

  it('zeigt Nick und Bob nur eigene Aufgaben und erlaubt ihnen nur deren Statusänderung', async () => {
    for (const name of ['Nick', 'Bob'] as const) {
      await signIn(users[name])
      const visible = await db.query<{ assignee: string }>('select assignee from public.todos')
      expect(visible.rows).toEqual([{ assignee: name }])
      const other = name === 'Nick' ? 'Bob' : 'Nick'
      expect((await db.query("update public.todos set status = 'done' where assignee = $1 returning id", [other])).rows).toHaveLength(0)
      expect((await db.query("update public.todos set status = 'done' where assignee = $1 returning id", [name])).rows).toHaveLength(1)
      await db.exec('rollback; begin')
    }
  })

  it('verweigert fremden Benutzern und Gästen Zugriff', async () => {
    await signIn(users.outsider)
    expect((await db.query('select id from public.todos')).rows).toHaveLength(0)
    await db.exec('reset role; set local role anon')
    await expect(db.query('select id from public.todos')).rejects.toThrow()
  })

  it('weist ungültige Zuordnungen ab', async () => {
    await signIn(users.Gero)
    await expect(db.query(
      "insert into public.todos(title, assignee, due_date, created_by) values ('Test', 'Andere', '2099-01-01', $1)",
      [users.Gero]
    )).rejects.toThrow()
  })
})
