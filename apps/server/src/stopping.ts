import type { RunningServer } from './server.ts';

/** Ends the process cleanly when it is told to stop (Ctrl+C, or the computer it runs on). What takes too long is cut off. */
export function whenStopped(close: () => Promise<void>, limit = 10000): void {
  let stopping = false;
  const stop = () => {
    if (stopping) return;
    stopping = true;
    setTimeout(() => {
      console.error('It did not stop in time, and is cut off.');
      process.exit(1);
    }, limit).unref();
    close().then(() => process.exit(0), () => {
      // Without the text of the fault, which can carry what somebody typed.
      console.error('It did not stop cleanly.');
      process.exit(1);
    });
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}

/**
 * Something broke where nothing held it. What is still right then is not known, so the program writes it down and ends itself.
 * Who runs it starts it anew. The text of the fault is not shown.
 */
export function whenBroken({ broke, close }: Pick<RunningServer, 'broke' | 'close'>, limit = 5000): void {
  let ending = false;
  process.on('uncaughtException', () => {
    if (ending) return;
    ending = true;
    setTimeout(() => process.exit(1), limit).unref();
    broke();
    close().catch(() => undefined).finally(() => process.exit(1));
  });
}
