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
  holder: string;
  /** How often it was taken, with this time. */
  tries: number;
  /** How long ago it was taken for the first time, in milliseconds. */
  since: number;
  /** Somebody had it before, began to send it, and never said how it ended. */
  begun: boolean;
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
  take(holder: string, hold: number): Promise<EmailTurn | undefined>;
  /** Right before it is sent: holds it anew and remembers that sending begins. Undefined: somebody else has it by now, or it is over. */
  begin(turn: EmailTurn, hold: number): Promise<{ kind: string; to: string; content: EmailContent } | undefined>;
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
  const values = [id, kind, to, JSON.stringify(content)];
  const made = (into: string) => `with one as (${into} on conflict do nothing returning id)`;
  if (company === undefined) {
    await ask(`${made('insert into email_from_us (id, kind, address, content) values (coalesce($1::uuid, gen_random_uuid()), $2, $3, $4)')} insert into email_turn (id) select id from one`, values);
  } else {
    await ask(`${made('insert into email (id, kind, address, content, company) values (coalesce($1::uuid, gen_random_uuid()), $2, $3, $4, $5)')} insert into email_turn (id, company) select id, $5 from one`, [...values, company]);
  }
}

const COLUMNS = 'id, kind, address as to, content, asked, state, ended';
interface FoundEmail { id: string; kind: string; to: string; content: EmailContent | null; asked: Date; state: string; ended: Date | null }

export function emailList(ask: Ask, within: Within): EmailList {
  /** One question about one email, in the table it stands in. A company's is asked within that company alone. */
  const about = <T extends object>({ company }: { company?: string }, sql: (table: string) => string, values: unknown[]): Promise<T[]> => (
    company === undefined ? ask<T>(sql('email_from_us'), values) : within(company, (inside) => inside<T>(sql('email'), values)));
  const over = (keep: boolean) => (keep ? 'update email_turn set next = null, held_by = null, held_until = null, begun = false' : 'delete from email_turn');
  return {
    async ready() {
      const [is] = await ask<{ there: boolean }>("select to_regclass('public.email_turn') is not null as there");
      return is?.there === true;
    },
    putFromUs: (email) => putEmail(ask, undefined, email),
    async take(holder, hold) {
      // Those that somebody else takes at this moment are passed over, so that two never wait for each other and never get the same one.
      const [took] = await ask<Omit<EmailTurn, 'company' | 'holder'> & { company: string | null }>(`with first as materialized (
          select id, begun from email_turn where next <= now() and (held_until is null or held_until < now()) order by next, id limit 1 for update skip locked)
        update email_turn t set held_by = $1, held_until = now() + make_interval(secs => $2::float8 / 1000), tries = t.tries + 1, first_try = coalesce(t.first_try, now())
        from first where t.id = first.id
        returning t.id, t.company, t.tries, (extract(epoch from now() - t.first_try) * 1000)::float8 as since, first.begun`, [holder, hold]);
      return took && { ...took, company: took.company ?? undefined, holder };
    },
    async begin(turn, hold) {
      const [found] = await about<{ kind: string; to: string; content: EmailContent }>(turn, (table) => `with mine as (
          update email_turn set begun = true, held_until = now() + make_interval(secs => $3::float8 / 1000) where id = $1 and held_by = $2 returning id)
        select kind, address as to, content from ${table} where id = (select id from mine) and state = 'waiting'`, [turn.id, turn.holder, hold]);
      return found;
    },
    async end(turn, how, keep) {
      // That an email went out, or that nobody is there, is true whoever says it. That it is left alone decides only who holds it.
      const sure = how === 'sent' || how === 'no-such-address';
      await about(turn, (table) => `with gone as (${over(keep)} where id = $1 and ($2 or held_by = $3) returning id)
        update ${table} set state = $4, ended = now(), content = case when $5 then content end where id = (select id from gone) and state = 'waiting'`, [turn.id, sure, turn.holder, how, keep]);
    },
    async again(turn, pause) {
      await ask('update email_turn set next = now() + make_interval(secs => $3::float8 / 1000), held_by = null, held_until = null, begun = false where id = $1 and held_by = $2', [turn.id, turn.holder, pause]);
    },
    async refusedLater(email, keep) {
      // It can come before this app has written down that the email was sent.
      await about(email, (table) => `with gone as (${over(keep)} where id = $1 returning id)
        update ${table} set state = 'no-such-address', ended = now(), content = case when $2 then content end where id = $1 and state <> 'no-such-address'`, [email.id, keep]);
    },
    async newest(most) {
      const turns = await ask<{ id: string; company: string | null }>('select id, company from email_turn order by asked desc, id limit $1', [most]);
      const waiting = await ask<{ count: number }>('select count(*)::int as count from email_turn where next is not null');
      const found = new Map<string, KeptEmail>();
      for (const company of new Set(turns.map((one) => one.company))) {
        const ids = turns.filter((one) => one.company === company).map(({ id }) => id);
        for (const { content, ended, ...one } of await about<FoundEmail>({ company: company ?? undefined }, (table) => `select ${COLUMNS} from ${table} where id = any($1)`, [ids])) {
          found.set(one.id, { ...one, ...(content && { content }), ...(ended && { ended }) });
        }
      }
      return { emails: turns.flatMap(({ id }) => found.get(id) ?? []), waiting: waiting[0]?.count ?? 0 };
    },
  };
}

export const emailRecords = (within: Within, company: string): EmailRecords => ({
  unreached: (addresses) => within(company, (ask) => ask<{ address: string; since: Date }>(`select address, ended as since from (
      select distinct on (lower(address)) address, ended, state from email
      where lower(address) = any(select lower(one) from unnest($1::text[]) one) and state in ('sent', 'no-such-address') order by lower(address), ended desc) last
    where state = 'no-such-address' order by address`, [addresses])),
});
