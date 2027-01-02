// Sends what stands on the list of emails, beside the answering. What holds when the app dies in the middle: docs/reference/emails.md.
import { createHash } from 'node:crypto';
import { setTimeout as wait } from 'node:timers/promises';
import type { BegunEmail, EmailList, EmailTurn } from '@madav-hr-management-v1/records';
import { emailKinds, isEmailKind, letters, wording, type EmailContent, type EmailKind, type Letter } from '@madav-hr-management-v1/shared';
import type { Alarm } from './alarms.ts';
import { emailLogo, shapeEmail } from './email-form.ts';
import type { Faults } from './faults.ts';
import type { Log } from './log.ts';
import { NotTaken, type Way } from './sending.ts';

export interface Emails {
  /** The door for alarms: each one becomes an email to the address of the setting. It is over once the email stands on the list, or went out without it. */
  tellAlarm(alarm: Alarm): Promise<void>;
  /** The service says later that the address of this email does not exist. `key` is the one it got. */
  refusedLater(key: string): Promise<void>;
  /** Switches the sending off and on, for trying alone. What is asked for meanwhile waits. */
  sending(on: boolean): void;
  /** Takes nothing new, and lets what is on its way come to its end. */
  stop(): Promise<void>;
}

/** All in milliseconds. */
export interface Times {
  /** How often it looks whether an email waits. */
  every: number;
  /** The longest time one sending may take. */
  limit: number;
  /** So long nobody else takes an email that is being sent. Longer than the limit, and than writing down how it ended. */
  hold: number;
  /** Until it is tried again: after the first try, the second, and so on. The last one holds from then on. */
  pauses: number[];
  /** So long it is tried. */
  day: number;
  /** Until the records are asked again while they are away. */
  away: number;
  /** After so long an email on its way counts as a slow one, and makes room for the next. */
  slow: number;
  /** So long it waits at the end for what is on its way. */
  end: number;
}
const MINUTE = 60_000;
export const TIMES: Times = {
  every: 1000, limit: 20_000, hold: MINUTE, pauses: [10_000, 30_000, 2 * MINUTE, 10 * MINUTE, 30 * MINUTE, 60 * MINUTE, 120 * MINUTE], day: 1440 * MINUTE, away: 3000, slow: 2000, end: 5000,
};
/** So many are on their way at once: quick ones, slow ones with them, and of one company. So neither one company nor a few emails that hang keep the others waiting. */
export const PLACES = { quick: 5, all: 20, company: 4 };
/** So often an email may go out without anybody knowing. Every one of these times it could have arrived. */
const MAY_DOUBT = { again: 2, leave: 1 };
/** So many companies it remembers, for whose turn it is. */
const REMEMBERED = 5000;

/** An email as it goes onto the list: what its kind says, in the look of every email. */
export const emailOf = <K extends EmailKind>(kind: K, to: string, letter: Letter): { kind: K; to: string; content: EmailContent } => ({ kind, to, content: shapeEmail(letter, { foot: wording.email.foot, logo: wording.appName }) });

const keyOf = ({ id, company }: { id: string; company?: string }) => (company === undefined ? id : `${company}.${id}`);
/** The same words give the same key, in every copy of the app. */
function keyFrom(words: string): string {
  const hash = createHash('sha256').update(words).digest('hex');
  return [hash.slice(0, 8), hash.slice(8, 12), `8${hash.slice(13, 16)}`, `8${hash.slice(17, 20)}`, hash.slice(20, 32)].join('-');
}

interface Parts { way?: Way; alarmTo?: string; faults: Pick<Faults, 'note' | 'report'>; log: Log }

/** Begins to send. Without a way nothing is sent: the emails stay on the list, and the log says so. */
export function keepEmails(list: EmailList, { way, alarmTo, faults, log }: Parts, times: Times = TIMES): Emails {
  const ended = new AbortController();
  const { signal } = ended;
  /** What is on its way, whose it is, and whether it is slow. */
  const busy = new Map<Promise<void>, { company?: string; slow: boolean }>();
  /** The companies that were served, the last one at the end. */
  const recent = new Set<string | undefined>();
  /** How those ended that the records have not written down yet. */
  const known = new Map<string, 'sent' | 'no-such-address'>();
  let on = true;

  // One question after the other, so that sending never takes more than one connection from the people.
  let before: Promise<unknown> = Promise.resolve();
  const inTurn = <T>(work: () => Promise<T>): Promise<T> => {
    const now = before.then(work);
    before = now.catch(() => undefined);
    return now;
  };
  const pauseAfter = (tries: number) => times.pauses[Math.min(tries, times.pauses.length) - 1] ?? times.day;

  /** Hands it on, and waits no longer than the limit, also where the way does not listen to it. */
  async function handOn(by: Way, key: string, to: string, content: EmailContent): Promise<'taken' | 'no-such-address' | 'not taken' | 'in doubt'> {
    const limit = new AbortController();
    const over = wait(times.limit, 'in doubt' as const, { signal: limit.signal, ref: false });
    over.catch(() => undefined);
    try {
      const sent = new Promise<'taken' | 'no-such-address'>((done) => { done(by.send({ key, to, content, pictures: [emailLogo()] }, limit.signal)); });
      sent.catch(() => undefined);
      return await Promise.race([sent, over]);
    } catch (fault) {
      // What the service says is written down nowhere: it can repeat the address.
      return fault instanceof NotTaken ? 'not taken' : 'in doubt';
    } finally { limit.abort(); }
  }

  /** How it ended is known. That is written down, however long the records take: otherwise it would be sent again. */
  async function settle(turn: EmailTurn, how: 'sent' | 'no-such-address'): Promise<void> {
    known.set(keyOf(turn), how);
    for (;;) {
      try {
        await inTurn(() => list.end(turn, how, way?.keeps ?? false));
        known.delete(keyOf(turn));
        return;
      } catch (fault) {
        faults.report(fault, 'emails');
        await wait(times.away, undefined, { signal });
      }
    }
  }

  /** Whether one more sending could deliver an email more often than its kind may bear. Only where the service does not know it by its key. */
  const mayDoubt = (kind: string) => MAY_DOUBT[isEmailKind(kind) ? emailKinds[kind].inDoubt : 'again'];

  async function send(by: Way, took: EmailTurn): Promise<void> {
    const was = known.get(keyOf(took));
    if (was) return settle(took, was);
    // A try can take as long as the limit, and the service has to know the key until its end.
    const email: BegunEmail | undefined = await inTurn(() => list.begin(took, times.hold, by.keepsKeys - times.limit));
    if (!email) return;
    const { turn, tries, since, doubts, keyed } = email;
    const ends = async (how: 'given-up' | 'in-doubt') => {
      await inTurn(() => list.end(turn, how, by.keeps ?? false));
      faults.note(how === 'given-up' ? 'email-given-up' : 'email-in-doubt', 'emails');
    };
    if (!keyed && doubts >= mayDoubt(email.kind)) return ends('in-doubt');
    const how = await handOn(by, keyOf(turn), email.to, email.content);
    if (how === 'taken') return settle(turn, 'sent');
    if (how === 'no-such-address') return settle(turn, how);
    const now = how === 'not taken' ? doubts : keyed ? Math.max(doubts, 1) : doubts + 1;
    if (!keyed && now >= mayDoubt(email.kind)) return ends('in-doubt');
    // Given up is only what surely did not go out.
    if (since >= times.day) return ends(now ? 'in-doubt' : 'given-up');
    // The last try comes when the day is over, and not long before.
    await inTurn(() => list.again(turn, Math.min(pauseAfter(tries), times.day - since), now));
    faults.note('sending-failed', 'emails');
  }

  /** Something has changed: a place is free, or it is the end. It is heard also when nobody rests at that moment. */
  let stirred = false;
  let wake = () => { /* nobody rests */ };
  const stir = () => { stirred = true; wake(); };
  const rest = (pause: number) => new Promise<void>((done) => {
    if (stirred) { done(); return; }
    const timer = setTimeout(done, pause);
    wake = () => { clearTimeout(timer); done(); };
  }).then(() => { stirred = false; });

  /** Sends it in a place of its own, and frees that when it is over. */
  function start(by: Way, turn: EmailTurn): void {
    const place = { company: turn.company, slow: false };
    const slow = setTimeout(() => { place.slow = true; stir(); }, times.slow);
    // What fails here on the side of the records is tried again when nobody holds the email any more.
    const work: Promise<void> = send(by, turn).catch((fault: unknown) => { if (!signal.aborted) faults.report(fault, 'emails'); }).finally(() => { clearTimeout(slow); busy.delete(work); stir(); });
    busy.set(work, place);
    recent.delete(turn.company);
    recent.add(turn.company);
    for (const oldest of recent) { if (recent.size <= REMEMBERED) break; recent.delete(oldest); }
  }

  /** The next one, where there is a place for it. */
  async function next(): Promise<EmailTurn | undefined> {
    const places = [...busy.values()];
    if (!on || places.length >= PLACES.all || places.filter((one) => !one.slow).length >= PLACES.quick) return undefined;
    const full = [...new Set(places.map(({ company }) => company))].filter((company) => places.filter((one) => one.company === company).length >= PLACES.company);
    return inTurn(() => list.take(times.hold, { recent: [...recent], full }));
  }

  async function run(by: Way): Promise<void> {
    // Until the change that brings the list has run, there is nothing to ask.
    let ready = false;
    while (!signal.aborted) {
      try {
        ready ||= await inTurn(() => list.ready());
        const turn = ready ? await next() : undefined;
        // Told to stop meanwhile, it gives the email back at once.
        if (turn && signal.aborted) await inTurn(() => list.again(turn, 0));
        else if (turn) start(by, turn);
        else await rest(times.every);
      } catch (fault) {
        if (signal.aborted) return;
        faults.report(fault, 'emails');
        await rest(times.away);
      }
    }
  }

  // A theme that is not there, or has lost a value an email needs, stops the start, and not the first act that sends one.
  if (way || alarmTo) shapeEmail(letters.test(new Date()), { foot: '', logo: '' });
  if (!way) log.warn('No way of sending emails is set, so none goes out. They are kept on the list until the setting EMAIL_WAY names one');
  if (!alarmTo) log.warn('The setting ALARM_EMAIL names no address, so no alarm becomes an email');
  const running = way ? run(way).catch(() => { if (!signal.aborted) log.error('Emails are not sent any more'); }) : Promise.resolve();

  return {
    async tellAlarm(alarm) {
      if (!alarmTo) return;
      const { kind, place, since } = alarm;
      const email = emailOf('alarm', alarmTo, letters.alarm(alarm));
      const began = Date.now();
      let id = keyFrom(`${kind} ${place} ${since.toISOString()}`);
      let tries = 0;
      let doubts = 0;
      let straight = 0;
      while (!signal.aborted) {
        // One that may have gone out already is not put on the list as well, unless the service knows it by its key.
        const keyed = way !== undefined && Date.now() - began < way.keepsKeys - times.limit;
        if (!doubts || keyed) try { await list.putFromUs({ ...email, id }); return; } catch { /* the records are away, and there is no list */ }
        // Every copy of the app tells the same alarm now, each with a time of its own. With the hour they all have one key, and the service or the list takes it once.
        id = keyFrom(`${kind} ${place} ${since.toISOString().slice(0, 13)}`);
        if (way && !way.keeps && on && Date.now() >= straight) {
          const how = await handOn(way, id, email.to, email.content);
          if (how === 'taken') return;
          if (how === 'in doubt') doubts = keyed ? Math.max(doubts, 1) : doubts + 1;
          if (!keyed && doubts >= MAY_DOUBT[emailKinds.alarm.inDoubt]) { faults.note('email-in-doubt', 'emails'); return; }
          faults.note('sending-failed', 'emails');
          tries += 1;
          straight = Date.now() + pauseAfter(tries);
        }
        if (Date.now() - began >= times.day) { faults.note(doubts ? 'email-in-doubt' : 'email-given-up', 'emails'); return; }
        // The records are asked every few seconds, whatever the pause of the service is: once they are back, the alarm goes onto the list.
        await wait(times.away, undefined, { signal }).catch(() => undefined);
      }
    },
    async refusedLater(key) {
      const [id = '', company] = key.split('.').reverse();
      await inTurn(() => list.refusedLater({ id, company }, way?.keeps ?? false));
    },
    sending(now) { on = now; stir(); },
    async stop() {
      ended.abort();
      stir();
      await Promise.race([Promise.allSettled([running, ...busy.keys()]), wait(times.end, undefined, { ref: false })]);
    },
  };
}
