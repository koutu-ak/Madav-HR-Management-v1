// Records with a log that is already long and old. Its lines are put in past the guards, by PostgreSQL's superuser, with the marks they would have.
import { Client } from 'pg';
import { readChanges, runChanges } from '../src/changes.ts';
import { startTryingRecords, type KeptCompany, type TryingRecords } from '../src/index.ts';

const ALWAYS = `alter table log enable trigger all; alter table log enable always trigger adds, enable always trigger stays, enable always trigger goes, enable always trigger whole;
  alter table log_book enable always trigger by_itself; alter table log_person enable always trigger by_itself; alter table log_keep enable always trigger keeps, enable always trigger stays, enable always trigger whole;`;
/** What only a superuser or the owner can do: the guards are taken away, something is done, and they stand there again. */
export const pastTheGuards = (sql: string): string => `alter table log disable trigger all; alter table log_book disable trigger by_itself; alter table log_person disable trigger by_itself; alter table log_keep disable trigger user; ${sql}; ${ALWAYS}`;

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
