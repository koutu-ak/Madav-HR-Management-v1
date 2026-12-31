// Walks with a fault of their own, run by every-screen.walk.ts alone, with the real settings.
import { fileURLToPath } from 'node:url';
import real from '../playwright.config.ts';

export default {
  ...real,
  testDir: '.',
  testMatch: ['left-out.ts', 'nothing-wrong.ts'],
  outputDir: fileURLToPath(new URL(`../results/faults-${process.pid}`, import.meta.url)),
  projects: [{ name: 'faults' }],
};
