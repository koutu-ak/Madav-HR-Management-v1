// The list of emails to send. How a step puts one there, and what holds when the app dies in the middle: docs/reference/emails.md.
import type { EmailContent, EmailState } from '@madav-hr-management-v1/shared';
import type { Within } from './companies.ts';
import type { Ask } from './faults.ts';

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
  /** Somebody had it before, began to send it, and never said how it ended. */
  before: boolean;
}

export interface KeptEmail { id: string; kind: string; to: string; content?: EmailContent; asked: Date; state: string; ended?: Date }
/** How an email is over. */
export type EmailEnd = Exclude<EmailState, 'waiting'>;

export interface EmailList {
  /** Whether the records have the shape for it yet. */
  ready(): Promise<boolean>;
  /** Puts an email from us there, which speaks of no company. One of a company goes there together with its act: `putEmail`. */
  putFromUs(email: EmailToSend): Promise<void>;
  /** Takes the one whose turn it is, for so many milliseconds. Nobody else gets it meanwhile, in no copy of the app. Who dies with it loses it then. */
  take(hold: number): Promise<EmailTurn | undefined>;
  /** Right before it is sent: holds it anew and remembers that sending begins. Undefined: somebody else has it by now, or it is over. */
  begin(turn: EmailTurn, hold: number): Promise<BegunEmail | undefined>;
  /** It is over. What it says is taken out, unless it is kept for the page of the trial. */
  end(turn: EmailTurn, how: EmailEnd, keep: boolean): Promise<void>;
  /** It did not go out. It is tried again after so many milliseconds. */
  again(turn: EmailTurn, pause: number): Promise<void>;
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
 * `ask` is the one of that work, and `company` the company it is for. It goes out by itself afterwards.
 */
export async function putEmail(ask: Ask, company: string | undefined, { id, kind, to, content }: EmailToSend): Promise<void> {
  // Its turn is written by PostgreSQL itself, in the same breath.
  const values = [id, kind, to, JSON.stringify(content)];
  if (company === undefined) await ask('insert into email_from_us (id, kind, address, content) values (coalesce($1::uuid, gen_random_uuid()), $2, $3, $4) on conflict do nothing', values);
  else await ask('insert into email (id, kind, address, content, company) values (coalesce($1::uuid, gen_random_uuid()), $2, $3, $4, $5) on conflict do nothing', [...values, company]);
}

const COLUMNS = 'id, kind, address as to, content, asked, state, ended';
interface FoundEmail { id: string; kind: string; to: string; content: EmailContent | null; asked: Date; state: string; ended: Date | null }

/** So many milliseconds from now. */
const later = (pause: string) => `now() + make_interval(secs => ${pause}::float8 / 1000)`;

export function emailList(ask: Ask, within: Within): EmailList {
  /** One question about one email, in the table it stands in. A company's is asked within that company alone. */
  const about = <T extends object>({ company }: { company?: string }, sql: (table: string) => string, values: unknown[]): Promise<T[]> => (
    company === undefined ? ask<T>(sql('email_from_us'), values) : within(company, (inside) => inside<T>(sql('email'), values)));
  const over = (keep: boolean) => (keep ? 'update email_turn set next = null' : 'delete from email_turn');
  return {
    async ready() {
      const [is] = await ask<{ there: boolean }>("select to_regclass('public.email_turn') is not null as there");
      return is?.there === true;
    },
    putFromUs: (email) => putEmail(ask, undefined, email),
    async take(hold) {
      // Those that somebody else takes at this moment are passed over, so that two never wait for each other and never get the same one.
      const [took] = await ask<{ id: string; company: string | null; until: string }>(`with first as materialized (
          select id from email_turn where next <= now() order by next, id limit 1 for update skip locked)
        update email_turn t set next = ${later('$1')} from first where t.id = first.id returning t.id, t.company, t.next::text as until`, [hold]);
      return took && { ...took, company: took.company ?? undefined };
    },
    async begin(turn, hold) {
      const [found] = await about<Omit<BegunEmail, 'turn'> & { until: string }>(turn, (table) => `with mine as (
          update email_turn set next = ${later('$3')} where id = $1 and next = $2::timestamptz returning id, next)
        update ${table} e set begun = true, tries = e.tries + 1, first_try = coalesce(e.first_try, now()) from mine where e.id = mine.id and e.state = 'waiting'
        returning e.kind, e.address as to, e.content, e.tries, (extract(epoch from now() - e.first_try) * 1000)::float8 as since, old.begun as before, mine.next::text as until`, [turn.id, turn.until, hold]);
      if (!found) return undefined;
      const { until, ...email } = found;
      return { ...email, turn: { ...turn, until } };
    },
    async end(turn, how, keep) {
      // That an email went out, or that nobody is there, is true whoever says it. That it is left alone decides only who holds it.
      const sure = how === 'sent' || how === 'no-such-address';
      await about(turn, (table) => `with gone as (${over(keep)} where id = $1 and ($2 or next = $3::timestamptz) returning id)
        update ${table} set state = $4, ended = now(), content = case when $5 then content end where id = (select id from gone) and state = 'waiting'`, [turn.id, sure, turn.until, how, keep]);
    },
    async again(turn, pause) {
      await about(turn, (table) => `with mine as (update email_turn set next = ${later('$3')} where id = $1 and next = $2::timestamptz returning id)
        update ${table} set begun = false where id = (select id from mine)`, [turn.id, turn.until, pause]);
    },
    async refusedLater(email, keep) {
      // It can come before this app has written down that the email was sent.
      await about(email, (table) => `with gone as (${over(keep)} where id = $1 returning id)
        update ${table} set state = 'no-such-address', ended = now(), content = case when $2 then content end where id = $1 and state <> 'no-such-address'`, [email.id, keep]);
    },
    async newest(most) {
      const waiting = await ask<{ count: number }>('select count(*)::int as count from email_turn where next is not null');
      const found: KeptEmail[] = [];
      for (const { company } of await ask<{ company: string | null }>('select distinct company from email_turn')) {
        const own = await about<FoundEmail>({ company: company ?? undefined }, (table) => `select ${COLUMNS} from ${table} order by asked desc, id limit $1`, [most]);
        found.push(...own.map(({ content, ended, ...one }) => ({ ...one, ...(content && { content }), ...(ended && { ended }) })));
      }
      return { emails: found.sort((a, b) => b.asked.getTime() - a.asked.getTime()).slice(0, most), waiting: waiting[0]?.count ?? 0 };
    },
  };
}

export const emailRecords = (within: Within, company: string): EmailRecords => ({
  unreached: (addresses) => within(company, (ask) => ask<{ address: string; since: Date }>(`select address, ended as since from (
      select distinct on (lower(address)) address, ended, state from email
      where lower(address) = any(select lower(one) from unnest($1::text[]) one) and state in ('sent', 'no-such-address') order by lower(address), ended desc) last
    where state = 'no-such-address' order by address`, [addresses])),
});
