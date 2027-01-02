// A real PostgreSQL 18 on this computer, for trying the app and for the tests alone. Never for real use.
import fs from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import type EmbeddedPostgres from 'embedded-postgres';
import { Client, Pool } from 'pg';
import { APP_ROLE, COMPANY, type KeptCompany } from './companies.ts';
import type { Ask } from './faults.ts';
import { madeUp, makeMadeUp } from './made-up.ts';
import { addSettings } from './set-up.ts';
import { letIn } from './sign-in.ts';

// No secret: it opens made-up information, on this computer alone.
const USER = 'trying';
const PASSWORD = 'for-trying-only';
/** The role that owns the tables and changes their shape. */
export const SHAPE_ROLE = 'madav_shape';

/** The same records, asked with another role: only for the PostgreSQL that is started here. */
export const asRole = (address: string, role: string): string => Object.assign(new URL(address), { username: role }).href;

export interface TryingRecords {
  /** Where the records are, for whoever looks after them: PostgreSQL's superuser, whom nothing binds. For tests, never for the app. */
  address: string;
  /** Where the app asks them, with its own role: the setting DATABASE_URL. */
  appAddress: string;
  /** Where their shape is changed: the setting SHAPE_DATABASE_URL. */
  shapeAddress: string;
  /** The made-up companies and people, made as the app makes every company. Their shape has to be there. The app itself could not list them. */
  madeUp(): Promise<KeptCompany[]>;
  /** For tests alone: the made-up companies by their names, bare and with an empty log, where there is none yet. */
  companies(): Promise<KeptCompany[]>;
  /** For tests alone: gives those their people, so that each can sign in with their address, and their settings. The log stays empty. */
  people(): Promise<void>;
  /** The number of the PostgreSQL process. */
  pid(): number | undefined;
  /** Asks them past the app, for tests alone. */
  directly<T = Record<string, unknown>>(sql: string): Promise<T[]>;
  /**
   * Tries to change the newest line of a company's log from outside. The app's role and the owner of the tables are refused: `refused` says how.
   * PostgreSQL's superuser can take the guards away, and does it. `back` undoes that. Undefined: there is no line yet.
   */
  forgeLog(company: string): Promise<{ line: number; refused: string[]; back(): Promise<void> } | undefined>;
  /** Takes the records away. What stands in them is kept. */
  away(): Promise<void>;
  /** Brings them back, at the same address. */
  back(): Promise<void>;
  /** Ends it. Records in a folder of their own are kept, the others are removed. */
  stop(): Promise<void>;
}

/** Starts it. With a folder, what stands in the records is there again at the next start. Without one, it is gone at the end. */
export async function startTryingRecords(folder?: string): Promise<TryingRecords> {
  await openToOthers(path.dirname(fileURLToPath(import.meta.resolve('embedded-postgres'))));
  if (folder) return startIn(path.resolve(folder), true);
  const passing = await fs.mkdtemp(path.join(os.tmpdir(), 'madav-hr-'));
  try { return await startIn(passing, false); } catch (fault) {
    await fs.rm(passing, { recursive: true, force: true });
    throw fault;
  }
}

async function startIn(home: string, kept: boolean): Promise<TryingRecords> {
  await fs.mkdir(home, { recursive: true });
  await fs.chmod(home, 0o755);
  await openToOthers(home);
  const data = path.join(home, 'records');
  const keeper = path.join(home, 'keeper.pid');
  await endWhatIsLeft(data, keeper);
  await fs.writeFile(keeper, String(process.pid));

  const Postgres = await loadPostgres();
  const heard: string[] = [];
  const hear = (message: unknown) => { heard.push(String(message).trim()); heard.splice(0, heard.length - 20); };
  const make = (databaseDir: string, port: number) => new Postgres({
    databaseDir,
    port,
    user: USER,
    password: PASSWORD,
    authMethod: 'scram-sha-256',
    createPostgresUser: isRoot(),
    autoRehydrateSymlinks: true,
    initdbFlags: ['--encoding=UTF8', '--locale=C', '--locale-provider=builtin', '--builtin-locale=C.UTF-8', ...(kept ? [] : ['--no-sync'])],
    postgresFlags: ['-c', 'listen_addresses=127.0.0.1', '-c', 'unix_socket_directories=', ...(kept ? [] : ['-c', 'fsync=off'])],
    onLog: hear,
    onError: hear,
  });
  const failed = (cause: unknown) => new Error(`PostgreSQL for trying did not start.\n${heard.join('\n')}`, { cause });

  if (!await exists(data)) await create(make, data).catch((cause: unknown) => { throw failed(cause); });

  // A free port can be taken by somebody else before PostgreSQL has it. Then the next one is tried.
  let port = 0;
  let server!: EmbeddedPostgres;
  for (let turn = 1; ; turn += 1) {
    port = await freePort();
    server = make(data, port);
    try { await server.start(); break; } catch (cause) { if (turn === 3) throw failed(cause); }
  }
  // A few connections are kept for a moment, because tests ask very often. Each is emptied of all it has before somebody else gets it, as if it were new.
  const pool = new Pool({ connectionString: addressAt(port), connectionTimeoutMillis: 3000, max: 8, idleTimeoutMillis: 300, allowExitOnIdle: true });
  pool.on('error', () => undefined);
  const directly = async <T>(sql: string, values?: unknown[]) => {
    const client = await pool.connect();
    const lost = () => undefined;
    client.on('error', lost);
    let clean = false;
    try {
      const { rows } = await client.query(sql, values);
      await client.query('discard all');
      clean = true;
      return rows as T[];
    } finally { client.off('error', lost); client.release(!clean); }
  };
  try { await directly(ROLES); } catch (cause) { await server.stop(); throw failed(cause); }

  const away = async () => {
    // Asked to stop a process that is gone already, the package would wait for ever.
    if (runningPid(data)) await server.stop();
  };
  return {
    address: addressAt(port),
    appAddress: asRole(addressAt(port), APP_ROLE),
    shapeAddress: asRole(addressAt(port), SHAPE_ROLE),
    async madeUp() {
      const client = new Client({ connectionString: addressAt(port), connectionTimeoutMillis: 3000 });
      await client.connect();
      const ask: Ask = async (sql, values) => (await client.query(sql, values)).rows;
      try {
        await makeMadeUp(async (work) => { await ask('begin'); await work(ask); await ask('commit'); }, async (name) => (await ask<KeptCompany>(`select id from ${COMPANY} where name = $1 limit 1`, [name]))[0]?.id);
        return await ask<KeptCompany>(`select id, name from ${COMPANY} where name = any($1) order by name`, [madeUp.map(({ name }) => name)]);
      } finally { await client.end(); }
    },
    async companies() {
      await directly(`insert into ${COMPANY} (name) select unnest($1::text[]) where not exists (select from ${COMPANY})`, [madeUp.map(({ name }) => name)]);
      return directly<KeptCompany>(`select id, name from ${COMPANY} order by name`);
    },
    async people() {
      for (const { name, people, size, follows } of madeUp) {
        const [company] = await directly<KeptCompany>(`select id, name from ${COMPANY} where name = $1`, [name]);
        if (!company) continue;
        const ask: Ask = (sql, values) => directly(sql, values);
        for (const person of people) await letIn(ask, company.id, person, person.address);
        await addSettings(ask, company.id, people[0].id, { name, size, ...follows });
      }
    },
    pid: () => runningPid(data),
    directly: (sql) => directly(sql),
    async forgeLog(company) {
      const [newest] = await directly<{ number: string }>('select number from log where company = $1 order by number desc limit 1', [company]);
      if (!newest) return undefined;
      const refused: string[] = [];
      for (const role of [APP_ROLE, SHAPE_ROLE]) {
        const client = new Client({ connectionString: asRole(addressAt(port), role), connectionTimeoutMillis: 3000 });
        await client.connect();
        try {
          await client.query("select set_config('madav.company', $1, false)", [company]);
          await client.query("update log set at = at - interval '1 hour' where number = $1", [newest.number]);
        } catch (fault) { refused.push(fault instanceof Error ? fault.message : String(fault)); } finally { await client.end(); }
      }
      const move = (how: string) => directly(`alter table log disable trigger stays; update log set at = at ${how} interval '1 hour' where company = '${company}' and number = ${Number(newest.number)}; alter table log enable always trigger stays`);
      await move('-');
      return { line: Number(newest.number), refused, back: async () => { await move('+'); } };
    },
    away,
    async back() {
      if (!runningPid(data)) await server.start().catch((cause: unknown) => { throw failed(cause); });
    },
    async stop() {
      await pool.end().catch(() => undefined);
      await away();
      await fs.rm(keeper, { force: true });
      if (!kept) await fs.rm(home, { recursive: true, force: true });
    },
  };
}

/** PostgreSQL refuses to run as root. Then it runs as the user "postgres", who is added where there is none. */
const isRoot = () => process.getuid?.() === 0;

const addressAt = (port: number) => `postgres://${USER}:${PASSWORD}@127.0.0.1:${port}/postgres`;

/** What somebody does once by hand at a hosting service: docs/reference/records.md. Records from before these roles are handed over. */
const ROLES = `do $$ declare one regclass; begin
  if not exists (select from pg_roles where rolname = '${APP_ROLE}') then create role ${APP_ROLE} login password '${PASSWORD}'; end if;
  if not exists (select from pg_roles where rolname = '${SHAPE_ROLE}') then create role ${SHAPE_ROLE} login password '${PASSWORD}'; end if;
  grant create on schema public to ${SHAPE_ROLE};
  revoke temporary on database postgres from public;
  for one in select oid from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and relowner = '${USER}'::regrole loop
    execute format('alter table %s owner to ${SHAPE_ROLE}', one);
  end loop;
end $$`;

const exists = (file: string) => fs.access(file).then(() => true, () => false);

/** Makes new, empty records beside their place and moves them there, so that half-made ones are never taken for whole ones. */
async function create(make: (databaseDir: string, port: number) => EmbeddedPostgres, data: string): Promise<void> {
  const fresh = `${data}.new`;
  for (let turn = 1; ; turn += 1) {
    await fs.rm(fresh, { recursive: true, force: true });
    try { await make(fresh, 0).initialise(); break; } catch (fault) {
      // As root, two that start at the same moment both want to add the user "postgres", and one of them fails.
      if (turn === 5 || !isRoot()) throw fault;
      await wait(300);
    }
  }
  await fs.rename(fresh, data);
}

/** The package ends the whole process by itself when a signal comes or the work is done. Here, who starts the records decides that. */
async function loadPostgres() {
  const events = ['SIGINT', 'SIGTERM', 'beforeExit', 'exit'];
  const heard: NodeJS.EventEmitter = process;
  const before = events.map((event) => new Set(heard.listeners(event)));
  const { default: Postgres } = await import('embedded-postgres');
  events.forEach((event, i) => {
    for (const listener of heard.rawListeners(event)) {
      const own = (listener as { listener?: Function }).listener ?? listener;
      if (!before[i]?.has(own)) heard.off(event, listener as () => void);
    }
  });
  return Postgres;
}

/** As root, PostgreSQL runs as another user, who has to get to its program and to the records. */
async function openToOthers(folder: string): Promise<void> {
  if (!isRoot()) return;
  for (let at = folder; at !== path.dirname(at); at = path.dirname(at)) {
    if (((await fs.stat(at)).mode & 0o001) === 0) {
      throw new Error(`PostgreSQL does not run as root, and other users cannot open ${at}. Start it as a normal user, or from another folder.`);
    }
  }
}

function alive(pid: number): boolean {
  try { process.kill(pid, 0); return true; } catch (fault) { return (fault as NodeJS.ErrnoException).code === 'EPERM'; }
}

function pidIn(file: string): number | undefined {
  try {
    const pid = Number.parseInt(readFileSync(file, 'utf8'), 10);
    return pid > 0 && alive(pid) ? pid : undefined;
  } catch { return undefined; }
}

const runningPid = (data: string) => pidIn(path.join(data, 'postmaster.pid'));

/** A start that was cut off leaves its PostgreSQL running. It is ended, once it has said itself that these are its records. */
async function endWhatIsLeft(data: string, keeper: string): Promise<void> {
  const pid = runningPid(data);
  if (!pid) return;
  if (pidIn(keeper)) throw new Error('It is running already, in another window. Stop that one first.');
  const port = Number((await fs.readFile(path.join(data, 'postmaster.pid'), 'utf8')).split('\n')[3]);
  const client = new Client({ connectionString: addressAt(port), connectionTimeoutMillis: 3000 });
  client.on('error', () => { /* it is about to be ended */ });
  try {
    await client.connect();
    const said = await client.query<{ folder: string }>("select current_setting('data_directory') as folder");
    if (said.rows[0]?.folder !== data) return;
  } catch { return; } finally { await client.end().catch(() => undefined); }
  process.kill(pid, 'SIGINT');
  for (let i = 0; i < 100 && alive(pid); i += 1) await wait(100);
}

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = net.createServer().once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address() as net.AddressInfo;
      probe.close(() => resolve(port));
    });
  });
}
