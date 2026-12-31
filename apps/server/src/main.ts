// The app as it runs for real: node apps/server/src/main.ts. Its settings come from the environment.
import { startServer } from './server.ts';
import { readSettings } from './settings.ts';
import { whenBroken, whenStopped } from './stopping.ts';

try {
  const server = await startServer(readSettings(process.env));
  whenStopped(server.close);
  whenBroken(server);
  void server.refused.then((why) => {
    console.error(`Madav HR ends.\n${why}`);
    server.close().catch(() => undefined).finally(() => process.exit(1));
  });
} catch (fault) {
  console.error(`Madav HR did not start.\n${fault instanceof Error ? fault.message : String(fault)}`);
  process.exit(1);
}
