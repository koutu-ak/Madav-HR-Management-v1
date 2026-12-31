// Records with a log that is already long and old. Its lines are put in past the guards, by PostgreSQL's superuser, with the marks they would have.
import { Client } from 'pg';
import { readChanges, runChanges } from '../src/changes.ts';
import { startTryingRecords, type KeptCompany, type TryingRecords } from '../src/index.ts';

const ALWAYS = `alter table log enable trigger all; alter table log enable always trigger adds, enable always trigger stays, enable always trigger goes, enable always trigger whole;
  alter table log_book enable always trigger by_itself; alter table log_person enable trigger all; alter table log_person enable always trigger by_itself, enable always trigger whole; alter table log_keep enable always trigger keeps, enable always trigger stays, enable always trigger whole;`;
/** What only a superuser or the owner can do: the guards are taken away, something is done, and they stand there again. */
export const pastTheGuards = (sql: string): string => `alter table log disable trigger all; alter table log_book disable trigger by_itself; alter table log_person disable trigger all; alter table log_keep disable trigger user; ${sql}; ${ALWAYS}`;

/** The key of the made-up person with this number. */
export const personKey = (i: number): string => `10000000-0000-4000-8000-${String(i).padStart(12, '0')}`;
export const person = (i: number, name = `Person ${i}`) => ({ id: personKey(i), name });

export async function startLogRecords() {
  const trying = await startTryingRecords();
  try {
    await runChanges(trying.shapeAddress, await readChanges());
    const [a, b] = await trying.companies() as [KeptCompany, KeptCompany];
    return { trying, a, b };
  } catch (fault) { await trying.stop(); throw fault; }
}

/**
 * A log of `lines` lines, evenly from `days` days ago until now, the work of `people` people. Each of them has something done to them too.
 * Person 1 does half of everything, and "bank-account-changed" is rare.
 */
export async function fillLog({ directly }: Pick<TryingRecords, 'directly'>, company: string, { lines, days, people = 10 }: { lines: number; days: number; people?: number }): Promise<void> {
  const key = (i: string) => `('10000000-0000-4000-8000-' || lpad((${i})::text, 12, '0'))::uuid`;
  await directly(pastTheGuards(`
    insert into log_person (company, id, name) select '${company}', ${key('i')}, 'Person ' || i from generate_series(1, ${people}) i on conflict do nothing;
    insert into log (company, number, at, kind, who, who_name, for_whom, for_whom_name, mark)
      with recursive made as materialized (select i as number, now() - make_interval(secs => ${days} * 86400.0 * (${lines} - i + 1) / ${lines}) as at,
          case when i % 1000 = 7 then 'bank-account-changed' else 'signed-in' end as kind, case when i % 2 = 0 then 1 else i % ${people} + 1 end as who, (i * 7) % ${people} + 1 as for_whom from generate_series(1, ${lines}) i),
        chain (number, mark) as (select 0, ''::bytea union all
          select number + 1, sha256(mark || convert_to(jsonb_build_array('${company}'::uuid, number + 1, (extract(epoch from now() - make_interval(secs => ${days} * 86400.0 * (${lines} - number) / ${lines})) * 1000000)::bigint,
            case when (number + 1) % 1000 = 7 then 'bank-account-changed' else 'signed-in' end, ${key(`case when (number + 1) % 2 = 0 then 1 else (number + 1) % ${people} + 1 end`)}, 'Person ' || (case when (number + 1) % 2 = 0 then 1 else (number + 1) % ${people} + 1 end),
            ${key(`((number + 1) * 7) % ${people} + 1`)}, 'Person ' || (((number + 1) * 7) % ${people} + 1), '{}'::jsonb)::text, 'UTF8')) from chain where number < ${lines})
      select '${company}', number, at, kind, ${key('who')}, 'Person ' || who, ${key('for_whom')}, 'Person ' || for_whom, mark from made join chain using (number) order by number;
    insert into log_book (company, number, at, mark) select company, number, at, mark from log where company = '${company}' order by number desc limit 1`));
  await directly('analyze log');
}

/** Holds a connection of its own, for what has to happen at the same time. */
export async function connected<T>(address: string, work: (client: Client) => Promise<T>): Promise<T> {
  const client = new Client({ connectionString: address });
  await client.connect();
  try { return await work(client); } finally { await client.end(); }
}

/** What somebody with every power over PostgreSQL could do after a change: every mark is worked out anew, and the end is written to fit. */
export const markedAnew = (company: string): string => `with recursive own as (select * from log where company = '${company}'), chain (number, at, mark) as (select gone, at, gone_mark from log_book where company = '${company}' union all
    select l.number, l.at, sha256(c.mark || convert_to(jsonb_build_array(l.company, l.number, (extract(epoch from l.at) * 1000000)::bigint, l.kind, l.who, l.who_name, l.for_whom, l.for_whom_name, l.fields)::text, 'UTF8')) from chain c join own l on l.number = c.number + 1),
  marked as (update log l set mark = c.mark from chain c where l.company = '${company}' and l.number = c.number)
  update log_book set (number, at, mark) = (select number, at, mark from chain order by number desc limit 1) where company = '${company}'`;

/** The 30 days are over: what waits counts since a second ago, in the setting and in the line about it. */
export const daysPassed = (company: string): string => `update log_keep set counts_from = date_trunc('milliseconds', now() - interval '1 second') where company = '${company}';
  update log set fields = fields || jsonb_build_object('from', (select to_char(counts_from at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') from log_keep where company = '${company}'))
    where company = '${company}' and number = (select max(number) from log where company = '${company}' and kind = 'log-keep-changed'); ${markedAnew(company)}`;
