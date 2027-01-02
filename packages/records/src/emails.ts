// The list of emails to send. How a step puts one there, and what holds when the app dies in the middle: docs/reference/emails.md.
import type { EmailContent, EmailState } from '@madav-hr-management-v1/shared';
import type { Within } from './companies.ts';
import type { Ask } from './faults.ts';
import type { Together } from './together.ts';

/** An email as it is put on the list. `id` is given only where the same one could be put there twice: then it stands there once. */
export interface EmailToSend { id?: string; kind: string; to: string; content: EmailContent }

/** An email whose turn it is, held for the one who took it. */
export interface EmailTurn {
  id: string;
  /** Undefined: it is from us. */
  company?: string;
  /** Until when it is held, just as it stands there. Who has an older time than that has lost it. */
  until: string;
}

/** An email that is about to be sent. */
export interface BegunEmail {
  kind: string;
  to: string;
  content: EmailContent;
  turn: EmailTurn;
  /** How often that was tried, with this time. */
  tries: number;
  /** How long ago it was tried for the first time, in milliseconds. */
  since: number;
  /** How often it may have gone out before, without anybody knowing. What was sent under a key that the service knew counts as one. */
  doubts: number;
  /** The service still knows the key from the first try: what it gets now is the same email to it. */
  keyed: boolean;
}

/** Whose emails: a company, or undefined for those from us. */
type Whose = string | undefined;

export interface KeptEmail { id: string; company?: string; kind: string; to: string; content?: EmailContent; asked: Date; state: string; ended?: Date }
/** How an email is over. */
export type EmailEnd = Exclude<EmailState, 'waiting'>;

export interface EmailList {
  /** Whether the records have the shape for it yet. */
  ready(): Promise<boolean>;
  /** Puts an email from us there, which speaks of no company. One of a company goes there together with its act: `putEmail`. */
  putFromUs(email: EmailToSend): Promise<void>;
  /**
   * Takes an email for so many milliseconds. Nobody else gets it meanwhile, in no copy of the app. Who dies with it loses it then.
   * The companies come in turn: one that was not served lately goes first, and then the one that was served longest ago. `recent` names them, the last one at its end.
   * `full` are those that have enough on their way. Within a company the oldest goes first.
   */
  take(hold: number, turns?: { recent?: Whose[]; full?: Whose[] }): Promise<EmailTurn | undefined>;
  /**
   * Right before it is sent: holds it anew, and counts that it may have gone out. Undefined: somebody else has it by now, or it is over.
   * `keys`: so many milliseconds after the first try the service still knows its key.
   */
  begin(turn: EmailTurn, hold: number, keys: number): Promise<BegunEmail | undefined>;
  /** It is over. What it says is taken out, unless it is kept for the page of the trial. */
  end(turn: EmailTurn, how: EmailEnd, keep: boolean): Promise<void>;
  /** It is tried again after so many milliseconds. `doubts`: it did surely not go out, so that again only those before count. */
  again(turn: EmailTurn, pause: number, doubts?: number): Promise<void>;
  /** The address of an email that was sent does not exist, as the service says later. */
  refusedLater(email: { id: string; company?: string }, keep: boolean): Promise<void>;
  /** For the page of the trial: the newest first, of all companies, and how many wait in all. */
  newest(most: number): Promise<{ emails: KeptEmail[]; waiting: number }>;
}

/** What a company can ask about its own emails. */
export interface EmailRecords {
  /** Which of these addresses do not exist: the last email that was sent there has shown it, at that time. */
  unreached(addresses: string[]): Promise<{ address: string; since: Date }[]>;
}

/**
 * Puts an email on the list, in the transaction of the act that causes it: both are kept, or neither.
 * `ask` is the one of that work, and `company` the company it is for. It goes out by itself afterwards. An `id` is there once in each company.
 */
export async function putEmail(ask: Ask, company: string | undefined, { id, kind, to, content }: EmailToSend): Promise<void> {
  // Its turn is written by PostgreSQL itself, in the same breath.
  const values = [id, kind, to, JSON.stringify(content)];
  if (company === undefined) await ask('insert into email_from_us (id, kind, address, content) values (coalesce($1::uuid, gen_random_uuid()), $2, $3, $4) on conflict do nothing', values);
  else await ask('insert into email (id, kind, address, content, company) values (coalesce($1::uuid, gen_random_uuid()), $2, $3, $4, $5) on conflict do nothing', [...values, company]);
}

/** What stands in the list in the place of an address that is not to be read there. */
const ELSEWHERE = 'see@email_to_account';

/**
 * Puts an email to somebody who has an account on the list of those from us, in the transaction of what causes it.
 * To whom it goes stands beside the list, in a table that nobody can list, and is found by the key of the email: that `id` has to be named for the transaction.
 */
export async function putToAccount(ask: Ask, id: string, { kind, to, content }: EmailToSend): Promise<void> {
  await putEmail(ask, undefined, { id, kind, to: ELSEWHERE, content });
  await ask('insert into email_to_account (id, address) values ($1, $2)', [id, to]);
}

const COLUMNS = 'id, kind, address as to, content, asked, state, ended';
interface FoundEmail { id: string; kind: string; to: string; content: EmailContent | null; asked: Date; state: string; ended: Date | null }

/** So many milliseconds from now. */
const later = (pause: string) => `now() + make_interval(secs => ${pause}::float8 / 1000)`;

/** The companies with an email whose time has come. It goes from one to the next through the index, so that a thousand emails of one cost no more than one. */
const DUE = `with recursive due (company) as (
    (select company from email_turn where company is not null and next <= now() order by company limit 1)
    union all select (select t.company from email_turn t where t.company > due.company and t.next <= now() order by t.company limit 1) from due where due.company is not null)
  select company from due where company is not null union all select null where exists (select from email_turn where company is null and next <= now())`;

export function emailList(ask: Ask, within: Within, together: Together): EmailList {
  /** One question about one email, in the table it stands in and with its turn as `mine` says. A company's is asked within that company alone. */
  const about = <T extends object>({ id, company }: { id?: string; company?: string }, sql: (table: string, mine: string) => string, values: unknown[], after: (own: Ask) => Promise<unknown> = async () => undefined): Promise<T[]> => (
    company === undefined ? together({ email: id }, async (own) => { const found = await own<T>(sql('email_from_us', 'company is null'), values); await after(own); return found; })
      : within(company, (inside) => { const all = [...values, company]; return inside<T>(sql('email', `company = $${all.length}`), all); }));
  /** To whom it really goes. Nobody: that address is gone. */
  const whereTo = ({ id, to }: { id: string; to: string }) => (to !== ELSEWHERE ? Promise.resolve(to)
    : together({ email: id }, async (own) => (await own<{ address: string }>('select address from email_to_account where id = $1', [id]))[0]?.address));
  /** The address of an email that is over goes in the same moment, unless the page of the trial needs it. */
  const forget = (id: string, keep: boolean) => async (own: Ask) => {
    if (!keep) await own("delete from email_to_account where id = $1 and exists (select from email_from_us where id = $1 and state <> 'waiting')", [id]);
  };
  const over = (keep: boolean) => (keep ? 'update email_turn set next = null' : 'delete from email_turn');
  return {
    async ready() {
      const [is] = await ask<{ there: boolean }>("select to_regclass('public.email_turn') is not null as there");
      return is?.there === true;
    },
    putFromUs: (email) => putEmail(ask, undefined, email),
    async take(hold, { recent = [], full = [] } = {}) {
      const due = (await ask<{ company: string | null }>(DUE)).map(({ company }) => company ?? undefined).filter((one) => !full.includes(one));
      const served = new Map(recent.map((one, i) => [one, i]));
      for (const company of due.sort((x, y) => (served.get(x) ?? -1) - (served.get(y) ?? -1))) {
        // Those that somebody else takes at this moment are passed over, so that two never wait for each other and never get the same one.
        const mine = company === undefined ? 'company is null' : 'company = $2';
        const [took] = await ask<{ id: string; until: string }>(`with first as materialized (
            select id from email_turn where ${mine} and next <= now() order by next, id limit 1 for update skip locked)
          update email_turn t set next = ${later('$1')} from first where t.${mine} and t.id = first.id returning t.id, t.next::text as until`, company === undefined ? [hold] : [hold, company]);
        if (took) return { ...took, company };
      }
      return undefined;
    },
    async begin(turn, hold, keys) {
      const [found] = await about<Omit<BegunEmail, 'turn'> & { until: string }>(turn, (table, mine) => `with mine as (
          update email_turn set next = ${later('$3')} where ${mine} and id = $1 and next = $2::timestamptz returning id, next),
        was as (select e.id, e.doubts, (extract(epoch from now() - coalesce(e.first_try, now())) * 1000)::float8 as since, mine.next::text as until from ${table} e join mine on mine.id = e.id where e.state = 'waiting')
        update ${table} e set tries = e.tries + 1, first_try = coalesce(e.first_try, now()), doubts = case when was.since < $4::float8 then greatest(e.doubts, 1) else e.doubts + 1 end
        from was where e.id = was.id
        returning e.kind, e.address as to, e.content, e.tries, was.since, was.doubts, was.since < $4::float8 as keyed, was.until`, [turn.id, turn.until, hold, keys]);
      if (!found) return undefined;
      const { until, ...email } = found;
      const to = await whereTo({ id: turn.id, to: email.to });
      if (to === undefined) throw new Error('Nobody knows to whom this email goes.');
      return { ...email, to, turn: { ...turn, until } };
    },
    async end(turn, how, keep) {
      // That an email went out, or that nobody is there, is true whoever says it. That it is left alone decides only who holds it.
      const sure = how === 'sent' || how === 'no-such-address';
      await about(turn, (table, mine) => `with gone as (${over(keep)} where ${mine} and id = $1 and ($2 or next = $3::timestamptz) returning id)
        update ${table} set state = $4, ended = now(), content = case when $5 then content end where id = (select id from gone) and state = 'waiting'`, [turn.id, sure, turn.until, how, keep], forget(turn.id, keep));
    },
    async again(turn, pause, doubts) {
      await about(turn, (table, mine) => `with mine as (update email_turn set next = ${later('$3')} where ${mine} and id = $1 and next = $2::timestamptz returning id)
        update ${table} set doubts = coalesce($4::int, doubts) where id = (select id from mine)`, [turn.id, turn.until, pause, doubts]);
    },
    async refusedLater(email, keep) {
      // It can come before this app has written down that the email was sent.
      await about(email, (table, mine) => `with gone as (${over(keep)} where ${mine} and id = $1 returning id)
        update ${table} set state = 'no-such-address', ended = now(), content = case when $2 then content end where id = $1 and state <> 'no-such-address'`, [email.id, keep], forget(email.id, keep));
    },
    async newest(most) {
      const waiting = await ask<{ count: number }>('select count(*)::int as count from email_turn where next is not null');
      const found: KeptEmail[] = [];
      for (const { company } of await ask<{ company: string | null }>('select distinct company from email_turn')) {
        const own = await about<FoundEmail>({ company: company ?? undefined }, (table, mine) => `select ${COLUMNS} from ${table} where ${table === 'email' ? mine : 'true'} order by asked desc, id limit $1`, [most]);
        found.push(...own.map(({ content, ended, ...one }) => ({ ...one, ...(company !== null && { company }), ...(content && { content }), ...(ended && { ended }) })));
      }
      const emails = found.sort((a, b) => b.asked.getTime() - a.asked.getTime()).slice(0, most);
      for (const one of emails) one.to = await whereTo(one) ?? '';
      return { emails, waiting: waiting[0]?.count ?? 0 };
    },
  };
}

export const emailRecords = (within: Within, company: string): EmailRecords => ({
  unreached: (addresses) => within(company, (ask) => ask<{ address: string; since: Date }>(`select address, ended as since from (
      select distinct on (lower(address)) address, ended, state from email
      where lower(address) = any(select lower(one) from unnest($1::text[]) one) and state in ('sent', 'no-such-address') order by lower(address), ended desc) last
    where state = 'no-such-address' order by address`, [addresses])),
});
