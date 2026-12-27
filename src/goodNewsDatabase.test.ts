import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const members = [1, 2, 3, 4].map(number => `00000000-0000-0000-0000-${String(number).padStart(12, '0')}`)
const outsider = '00000000-0000-0000-0000-000000000005'
const inactive = '00000000-0000-0000-0000-000000000006'
const first = '10000000-0000-0000-0000-000000000001'
const second = '10000000-0000-0000-0000-000000000002'

describe('Good-News-Datenbank in isoliertem PostgreSQL', () => {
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
    await db.exec(await readFile(new URL('../supabase/migrations/20261227170000_good_news.sql', import.meta.url), 'utf8'))
    await db.exec(`
      insert into public.good_news_articles(id, original_url, original_title, source, author, published_at, processed_at, is_current, headline, summary, topic, selected_at)
      values ('${first}', 'https://commission.europa.eu/news/first', 'Erster Titel', 'Europäische Kommission', 'Europäische Kommission', now(), now(), true, 'Erste Nachricht', 'Eine gute Nachricht.', 'Welt', now());
      insert into public.good_news_articles(id, original_url, original_title, source, author, published_at)
      values ('${second}', 'https://commission.europa.eu/news/second', 'Zweiter Titel', 'Europäische Kommission', 'Europäische Kommission', now());
    `)
  }, 30000)
  afterAll(async () => { await db?.close() })

  it('verweigert Gästen, Fremden und inaktiven Konten den Zugriff', async () => {
    await db.exec('set role anon')
    await expect(db.query('select * from public.good_news_articles')).rejects.toThrow()
    await expect(db.query('select public.reserve_good_news_run()')).rejects.toThrow()
    await db.exec('reset role; set role authenticated')
    for (const id of [outsider, inactive]) {
      await db.query("select set_config('request.jwt.claim.sub', $1, false)", [id])
      expect((await db.query('select * from public.good_news_articles')).rows).toHaveLength(0)
      await expect(db.query(`insert into public.good_news_dismissals(article_id,user_id) values ('${first}','${id}')`)).rejects.toThrow()
    }
    await expect(db.query('select public.reserve_good_news_run()')).rejects.toThrow()
    await expect(db.query('select * from public.good_news_runs')).rejects.toThrow()
    await db.exec('reset role')
  })

  it('zeigt allen Mitgliedern nur die aktuelle Nachricht und verbietet zentrale Änderungen', async () => {
    await db.exec('set role authenticated')
    for (const id of members) {
      await db.query("select set_config('request.jwt.claim.sub', $1, false)", [id])
      expect((await db.query<{ id: string }>('select id from public.good_news_articles')).rows).toEqual([{ id: first }])
      await expect(db.query(`update public.good_news_articles set headline='Manipuliert' where id='${first}'`)).rejects.toThrow()
      await expect(db.query(`insert into public.good_news_articles(original_url, original_title, source, author, published_at) values ('https://commission.europa.eu/a','A','Europäische Kommission','A',now())`)).rejects.toThrow()
    }
    await db.exec('reset role')
  })

  it('speichert Ausblendungen nur persönlich und lässt die nächste Nachricht erscheinen', async () => {
    await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${members[0]}', false)`)
    await db.query(`insert into public.good_news_dismissals(article_id,user_id) values ('${first}','${members[0]}')`)
    await expect(db.query(`insert into public.good_news_dismissals(article_id,user_id) values ('${first}','${members[1]}')`)).rejects.toThrow()
    await expect(db.query(`insert into public.good_news_dismissals(article_id,user_id) values ('${second}','${members[0]}')`)).rejects.toThrow()
    await db.query("select set_config('request.jwt.claim.sub', $1, false)", [members[1]])
    expect((await db.query('select * from public.good_news_dismissals')).rows).toHaveLength(0)
    expect((await db.query('select id from public.good_news_articles')).rows).toHaveLength(1)
    await db.exec(`reset role; update public.good_news_articles set is_current=false where id='${first}'; update public.good_news_articles set is_current=true, headline='Neu', summary='Neu.', topic='Welt', selected_at=now() where id='${second}'; set role authenticated; select set_config('request.jwt.claim.sub', '${members[0]}', false)`)
    expect((await db.query<{ id: string }>('select id from public.good_news_articles')).rows).toEqual([{ id: second }])
    expect((await db.query<{ article_id: string }>('select article_id from public.good_news_dismissals')).rows).toEqual([{ article_id: first }])
    await db.exec(`reset role; update public.good_news_articles set is_current=false, headline=null, summary=null, topic=null, selected_at=null where id='${second}'; update public.good_news_articles set is_current=true where id='${first}'`)
  })

  it('begrenzt Sommer- und Winterzeit auf drei eindeutige Berliner Slots', async () => {
    const reserve = async (timestamp: string) => (await db.query<{ id: string | null }>('select public._reserve_good_news_slot($1::timestamptz) as id', [timestamp])).rows[0].id
    expect(await reserve('2026-03-29T04:00:00Z')).toBeTruthy()
    const duplicates = await Promise.all(Array.from({ length: 8 }, () => reserve('2026-03-29T04:20:00Z')))
    expect(duplicates.every(id => id === null)).toBe(true)
    const simultaneous = await Promise.all(Array.from({ length: 8 }, () => reserve('2026-04-01T04:00:00Z')))
    expect(simultaneous.filter(Boolean)).toHaveLength(1)
    expect(await reserve('2026-03-29T12:00:00Z')).toBeTruthy()
    expect(await reserve('2026-03-29T20:00:00Z')).toBeTruthy()
    expect(await reserve('2026-03-29T05:00:00Z')).toBeNull()
    expect(await reserve('2026-10-25T05:00:00Z')).toBeTruthy()
    expect(await reserve('2026-10-25T13:00:00Z')).toBeTruthy()
    expect(await reserve('2026-10-25T21:00:00Z')).toBeTruthy()
    expect((await db.query("select * from public.good_news_runs where berlin_date='2026-03-29'")).rows).toHaveLength(3)
    await db.exec('set role service_role')
    await expect(db.query("select public._reserve_good_news_slot(now())")).rejects.toThrow()
    await expect(db.query('select * from public.good_news_runs')).rejects.toThrow()
    await db.exec('reset role')
  })

  it('veröffentlicht nur gültige, unverarbeitete Kandidaten atomar', async () => {
    const run = (await db.query<{ id: string }>("select public._reserve_good_news_slot('2026-06-01T04:00:00Z') as id")).rows[0].id
    await db.exec('set role service_role')
    const call = (summary: string) => db.query('select public.finish_good_news_run($1, $2, $3::uuid[], $4, $5, $6, $7)', [run, 'completed', [second], second, 'Eine gute Nachricht', summary, 'Wissenschaft'])
    await expect(call(Array(36).fill('Wort').join(' '))).rejects.toThrow()
    await call('Ein Fortschritt.')
    await expect(call('Noch einmal.')).rejects.toThrow()
    await db.exec('reset role')
    const current = await db.query<{ id: string; summary: string; processed_at: string }>('select id, summary, processed_at from public.good_news_articles where is_current')
    expect(current.rows[0]).toMatchObject({ id: second, summary: 'Ein Fortschritt.' })
    expect(current.rows[0].processed_at).toBeTruthy()
  })
})
