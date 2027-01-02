// A walk that breaks a question off itself: the browser tells of it a moment later, and only then the screen can be looked at again.
import { expect, type Page } from '@playwright/test';
import type { EveryScreen } from './every-screen.ts';

/** Does something whose question is broken off on its way, waits until the browser has said so in both its ways, and takes that one fault off the list. Any later one is a fault. */
export async function losesOne(page: Page, everyScreen: EveryScreen, work: () => Promise<void>): Promise<void> {
  const told = Promise.all([page.waitForEvent('requestfailed'), page.waitForEvent('console', (message) => message.type() === 'error' && message.text().startsWith('Failed to load resource'))]);
  await Promise.all([told, work()]);
  await expect(everyScreen.holds()).rejects.toThrow('A request failed');
}
