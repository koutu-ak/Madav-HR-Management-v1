// Setting up a company: the invitation, the answers, and the making of the company, whole or not at all. How it holds together: docs/reference/setting-up.md.
// A key never comes in here, only its mark. An invitation itself is made in src/invitations.ts, with the address of the role that owns the tables.
import { plainAddress, type LogPerson } from '@madav-hr-management-v1/shared';
import { COMPANY, type Within } from './companies.ts';
import type { Ask } from './faults.ts';
import { HOLDS } from './holds.ts';
import { actingIn } from './log.ts';
import { nameNow } from './named.ts';
import { letIn, naming } from './sign-in.ts';
import type { Together } from './together.ts';

export interface KeptAnswers { name?: string; country?: string; zone?: string; size?: string }
/** What somebody has answered so far, and the address they were invited with. */
export interface KeptSetUp { address: string; answers: KeptAnswers }

/** What follows from the country. What is usual there, the rules know. */
export interface FollowsCountry { country: string; currency: string; dates: string; numbers: string; zone: string }
/** All a company is made of. */
export interface NewCompany extends FollowsCountry { name: string; size: string; /** The name of the first person. */ person: string }

export interface SetUpRecords {
  /**
   * Looks at an invitation. Where `session` is signed in with its address, they take it up: then it is `yours`.
   * Undefined: it is over, was taken back, or never was. `used`: a company was made with it.
   */
  look(invitation: Buffer, session?: Buffer): Promise<{ state: 'holds'; address: string } | { state: 'yours' | 'used' } | undefined>;
  /** What whoever is signed in has answered so far. Undefined: they have no invitation that holds, or nobody is signed in. */
  read(session: Buffer): Promise<KeptSetUp | undefined>;
  /** Keeps these answers, and gives back all there are. A new country without a time zone leaves that one open. */
  answer(session: Buffer, answers: KeptAnswers): Promise<KeptSetUp | undefined>;
  /** Makes the company, and goes into it with this sign-in. False: there is nothing to make any more, because somebody was quicker, or the invitation is over. */
  make(session: Buffer, company: Omit<NewCompany, 'name' | 'country' | 'size'>): Promise<boolean>;
}

const given = <T extends object>(from: { [K in keyof T]: T[K] | null }): T => Object.fromEntries(Object.entries(from).filter(([, value]) => value !== null)) as T;

export function setUpRecords(within: Within, together: Together): SetUpRecords {
  /** The one they answer: the first they took up that holds. Their account is named from here on. */
  const openFor = async (ask: Ask, session: Buffer): Promise<{ mark: Buffer; account: string; company: string; address: string } | undefined> => {
    const [is] = await ask<{ account: string }>('select account from session where mark = $1 and until > now()', [session]);
    if (!is) return undefined;
    await nameNow(ask, { account: is.account, session });
    return (await ask<{ mark: Buffer; account: string; company: string; address: string }>(`select mark, account, company, address from company_invitation where account = $1 and ${HOLDS} order by made, mark limit 1`, [is.account]))[0];
  };
  const ANSWERS = 'address, name, country, zone, size';
  type Found = { address: string } & { [K in keyof Required<KeptAnswers>]: string | null };
  const told = (found: Found | undefined): KeptSetUp | undefined => { if (!found) return undefined; const { address, ...answers } = found; return { address, answers: given<KeptAnswers>(answers) }; };

  return {
    look: (invitation, session) => together({ invitation, session }, async (ask) => {
      const [is] = await ask<{ address: string; account: string | null; used: boolean; holds: boolean }>(`select address, account, used is not null as used, ${HOLDS} as holds from company_invitation where mark = $1`, [invitation]);
      if (is?.used) return { state: 'used' };
      if (!is?.holds) return undefined;
      const [who] = session ? await ask<{ account: string }>('select account from session where mark = $1 and until > now()', [session]) : [];
      if (who) {
        await nameNow(ask, { account: who.account, invitation });
        const took = await ask(`update company_invitation set account = $2 where mark = $1 and address = (select address from account where id = $2) and ${HOLDS} returning mark`, [invitation, who.account]);
        if (took.length) return { state: 'yours' };
      }
      return { state: 'holds', address: is.address };
    }),

    read: (session) => together({ session }, async (ask) => {
      const open = await openFor(ask, session);
      return open && told((await ask<Found>(`select ${ANSWERS} from company_invitation where mark = $1`, [open.mark]))[0]);
    }),

    answer: (session, { name, country, zone, size }) => together({ session }, async (ask) => {
      const open = await openFor(ask, session);
      return open && told((await ask<Found>(`update company_invitation set name = coalesce($2, name), country = coalesce($3, country), zone = case when $3 is null then zone else $4 end, size = coalesce($5, size)
        where mark = $1 and ${HOLDS} returning ${ANSWERS}`, [open.mark, name, country, zone, size]))[0]);
    }),

    async make(session, follows) {
      const open = await together({ session }, (ask) => openFor(ask, session));
      if (!open) return false;
      const { mark, company, account, address } = open;
      return actingIn(naming(within, { account, session, address }), company)((who: LogPerson | undefined) => who && madeLines(who), async (ask) => {
        // Whoever presses at the same moment waits here, in whichever copy of the app, and finds that it is used.
        const [answers] = await ask<{ name: string | null; country: string | null; size: string | null }>(`select name, country, size from company_invitation where mark = $1 and ${HOLDS} for update`, [mark]);
        if (!answers || answers.name === null || answers.country === null || answers.size === null) return undefined;
        const holds = await ask('select from session where mark = $1 and until > now() for update', [session]);
        if (!holds.length) return undefined;
        const who = await makeCompany(ask, company, address, { ...follows, name: answers.name, country: answers.country, size: answers.size });
        await useUp(ask, mark);
        // Also where they are signed in on another device and wait for a company.
        await ask('update session set company = $1 where account = $2 and (mark = $3 or company is null)', [company, account, session]);
        return who;
      }).then((who) => who !== undefined);
    },
  };
}

/** An invitation makes one company, and is used up in the same work. */
export const useUp = (ask: Ask, mark: Buffer) => ask('update company_invitation set used = now() where mark = $1', [mark]);

/** The lines a new company begins with. */
const madeLines = (who: LogPerson) => [{ kind: 'company-set-up', who }, { kind: 'let-in', who, forWhom: who }];

/** Everything a company is made of, within that company, and with the address and the account of the first person named. It is one part of the work that uses the invitation up. */
export async function makeCompany(ask: Ask, company: string, address: string, { name, person, size, ...follows }: NewCompany, id?: string): Promise<LogPerson> {
  await ask(`insert into ${COMPANY} (id, name) values ($1, $2)`, [company, name]);
  const [key] = id === undefined ? await ask<{ id: string }>('select gen_random_uuid() as id') : [{ id }];
  if (!key) throw new Error('PostgreSQL gives no new key.');
  const who = { id: key.id, name: person };
  if (await letIn(ask, company, who, plainAddress(address)) !== 'let-in') throw new Error('The first person of a new company could not be let in.');
  await addSettings(ask, company, who.id, { name, size, ...follows });
  return who;
}

export async function addSettings(ask: Ask, company: string, first: string, { name, size, country, currency, dates, numbers, zone }: Omit<NewCompany, 'person'>): Promise<void> {
  await ask('insert into legal_company (company, main, name, country, currency, dates, numbers, zone) select $1, true, $2, $3, $4, $5, $6, $7 where not exists (select from legal_company where company = $1)', [company, name, country, currency, dates, numbers, zone]);
  await ask('insert into company_setting (company, first_person, size) values ($1, $2, $3) on conflict (company) do nothing', [company, first, size]);
}
