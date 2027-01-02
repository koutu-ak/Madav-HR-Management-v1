import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';

/** The whole app, started by `npm start` as a person does, with records of its own. */
export interface App {
  address: string;
  /** Everything it has said in its window. */
  said(): string;
  /** Types a line into its window, and waits until it answers so. */
  type(line: string, answer: RegExp): Promise<void>;
  /** Ends it. It fails when something was left running. */
  stop(): Promise<void>;
}

const PATIENCE = 60_000;

/** `as`: "trial" starts the trial version, as at the hosting service. */
export async function startApp(as?: 'trial'): Promise<App> {
  const keeper = spawn(process.execPath, [fileURLToPath(new URL('./keeper.ts', import.meta.url)), ...(as ? [as] : [])], { detached: true });
  const ended = once(keeper, 'close');
  let said = '';
  const hear = (part: Buffer) => { said += part.toString(); };
  keeper.stdout.on('data', hear);
  keeper.stderr.on('data', hear);
  keeper.stdin.on('error', () => undefined);   // what it said tells why it ended

  const until = (what: RegExp, from = 0) => new Promise<RegExpExecArray>((resolve, reject) => {
    const look = () => {
      const found = what.exec(said.slice(from));
      if (found) { finish(); resolve(found); }
    };
    const fail = (why: string) => { finish(); reject(new Error(`The app ${why} before it said ${what}. It said:\n${said}`)); };
    const close = () => fail('ended');
    const limit = setTimeout(() => fail('took too long'), PATIENCE);
    const finish = () => { clearTimeout(limit); keeper.off('close', close); keeper.stdout.off('data', look); };
    keeper.stdout.on('data', look);
    keeper.on('close', close);
    look();
  });
  const stop = async () => {
    keeper.stdin.end();
    const [code] = await ended;
    if (code !== 0) throw new Error(`The app did not stop cleanly. It said:\n${said}`);
  };

  try {
    const [, address = ''] = await until(/Open this in your browser: (\S+)\s/);
    return {
      address,
      said: () => said,
      async type(line, answer) {
        const from = said.length;
        keeper.stdin.write(`${line}\n`);
        await until(answer, from);
      },
      stop,
    };
  } catch (fault) {
    await stop().catch(() => undefined);
    throw fault;
  }
}
