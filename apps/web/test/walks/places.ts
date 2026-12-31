import { createServer } from 'vite';
import { pageConfig } from '../../src/build.ts';

/** The addresses of the places that have no screen yet, from the app's own list. That list names .tsx files, which only Vite can read. */
export async function withoutScreen(): Promise<string[]> {
  // Vite says "development" in this process and leaves it there. The app of the next walk would be built so, which is not the app people get.
  const { NODE_ENV } = process.env;
  const vite = await createServer({ ...pageConfig, appType: 'custom', server: { middlewareMode: true, ws: false, watch: null }, optimizeDeps: { noDiscovery: true } });
  try {
    const { places } = await vite.ssrLoadModule('/src/places.ts') as typeof import('../../src/places.ts');
    return places.filter((one) => !one.screen).map((one) => one.path);
  } finally {
    await vite.close();
    if (NODE_ENV === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = NODE_ENV;
  }
}
