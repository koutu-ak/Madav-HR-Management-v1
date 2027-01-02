// A browser for the tests: it keeps the cookies it gets, sends them along, and says where its questions come from, as a real one does.
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { openRecords, startTryingRecords, type KeptCompany, type TryingRecords } from '@madav-hr-management-v1/records';
import { startServer, type RunningServer } from '../src/server.ts';
import type { Settings } from '../src/settings.ts';

export interface Said { status: number; is: Record<string, unknown>; headers: Headers; took: number }

export function openBrowser(address: string, more: Record<string, string> = {}) {
  const cookies = new Map<string, string>();
  return {
    cookies,
    /** The company the page shows, and for whom it was made. It says both with every question. */
    company: undefined as string | undefined,
    person: undefined as string | undefined,
    /** Everything the last answers have said about cookies, as it was written. */
    given: [] as string[],
    async ask(where: string, method = 'GET', body?: unknown, headers: Record<string, string> = {}, at = address): Promise<Said> {
      const began = performance.now();
      const answer = await fetch(at + where, {
        method, body: body === undefined ? undefined : JSON.stringify(body),
        headers: { ...(method !== 'GET' && { origin: at }), ...(cookies.size && { cookie: [...cookies].map(([name, value]) => `${name}=${value}`).join('; ') }), ...(body !== undefined && { 'content-type': 'application/json' }), ...(this.company && { 'madav-company': this.company }), ...(this.person && { 'madav-person': this.person }), ...more, ...headers },
      });
      const text = await answer.text();
      const took = performance.now() - began;
      for (const one of answer.headers.getSetCookie()) {
        this.given.push(one);
        const [, name = '', value = ''] = /^([^=]+)=([^;]*)/.exec(one) ?? [];
        if (value) cookies.set(name, value); else cookies.delete(name);
      }
      return { status: answer.status, is: text.startsWith('{') ? JSON.parse(text) as Record<string, unknown> : { text }, headers: answer.headers, took };
    },
    /** The same browser, with the cookies it has now. What happens to one afterwards, the other does not hear. */
    copy() { const other = openBrowser(address, more); for (const [name, value] of cookies) other.cookies.set(name, value); other.company = this.company; other.person = this.person; return other; },
    /** Loads the page anew: from now on it shows whoever is signed in, and their company. */
    async loads(at?: string) {
      const { company, person, who } = (await this.ask('/api/sign-in', 'GET', undefined, {}, at)).is as { company?: { id: string }; person?: string; who?: string };
      this.company = company?.id;
      this.person = person ?? who;
    },
    /** Chooses a company, and shows it from then on. */
    async chooses(company: string): Promise<Said> { const said = await this.ask('/api/sign-in/company', 'PUT', { company }); await this.loads(); return said; },
  };
}
export type Browser = ReturnType<typeof openBrowser>;

/** Records with the made-up people, and as many copies of the app on them as a test needs. */
export async function startCopies(copies: Partial<Settings>[]) {
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'madav-hr-page-'));
  await fs.writeFile(path.join(folder, 'index.html'), '<p>The page.</p>');
  let trying: TryingRecords | undefined;
  const servers: RunningServer[] = [];
  const stop = async () => {
    for (const server of servers) await server.close();
    await trying?.stop();
    await fs.rm(folder, { recursive: true, force: true });
  };
  try {
    trying = await startTryingRecords();
    const shaping = openRecords(trying.shapeAddress, { onLost: () => undefined });
    try { await shaping.shape(); await shaping.addFirstGreeting('Hello.'); } finally { await shaping.close(); }
    const [a, b] = await trying.companies() as [KeptCompany, KeptCompany];
    await trying.people();
    for (const more of copies) servers.push(await startServer({ databaseUrl: trying.appAddress, shapeUrl: trying.shapeAddress, host: '127.0.0.1', port: 0, pageFolder: folder, emailWay: 'trial', watchPage: true, logPage: true, ...more }, { log: false }));
    return { trying, servers, a, b, folder, stop };
  } catch (fault) { await stop(); throw fault; }
}

/** The newest email to this address, and the code in it. */
export async function newest(trying: TryingRecords, to: string): Promise<{ kind: string; text: string; subject: string; code: string } | undefined> {
  const [found] = await trying.directly<{ kind: string; text: string; subject: string }>(`select e.kind, e.content->>'text' as text, e.content->>'subject' as subject from email_from_us e join email_to_account t on t.id = e.id where t.address = '${to}' order by e.asked desc limit 1`);
  return found && { ...found, code: /^\d{6}$/m.exec(found.text)?.[0] ?? '' };
}

/** The code of the newest email to this address, as the page of the trial emails shows it. */
async function shownCode(browser: Browser, to: string, at?: string): Promise<string> {
  const { emails = [] } = (await browser.ask('/api/emails', 'GET', undefined, {}, at)).is as { emails?: { to: string; content?: { text: string } }[] };
  return /^\d{6}$/m.exec(emails.find((one) => one.to === to)?.content?.text ?? '')?.[0] ?? '';
}

/** Goes through the whole of it as a person does. Without the records at hand the code comes from the page of the trial emails. `at`: another copy of the app than the browser began with. */
export async function signIn(browser: Browser, trying: TryingRecords | undefined, address: string, own = false, at?: string): Promise<Said> {
  await browser.ask('/api/sign-in/code', 'POST', { address }, {}, at);
  const code = trying ? (await newest(trying, address))?.code : await shownCode(browser, address, at);
  const said = await browser.ask('/api/sign-in', 'POST', { code, own }, {}, at);
  await browser.loads(at);
  return said;
}

/** So much time goes by for the codes and the waits. */
export const later = (trying: TryingRecords, minutes: number) => trying.directly(`update sign_in set asked = asked - interval '${minutes} minutes'; update sign_in_wrong set quarter = quarter - interval '1000 years ${minutes} minutes'; update sign_in_wrong set quarter = quarter + interval '1000 years';
  update sign_in_tries set wrong_since = wrong_since - interval '${minutes} minutes', codes_since = codes_since - interval '${minutes} minutes', waits_until = waits_until - interval '${minutes} minutes'`);
