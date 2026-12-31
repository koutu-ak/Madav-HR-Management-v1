// Left out on purpose: every-screen.walk.ts checks that this makes a run red.
import { test } from '@playwright/test';

test.skip('a walk somebody has switched off', () => undefined);

test('a walk that stops in its middle', () => {
  test.skip(true, 'on purpose');
});
