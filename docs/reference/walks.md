# The walks: every screen in a real browser

A walk opens the whole app in a browser and does what a person does. Each one runs in four forms: computer and phone, light and dark.
They stand in `apps/web/test/walks/`, one file a subject, named `<subject>.walk.ts`. The tool is `@playwright/test` (licence: Apache 2.0).

## Running them

- All: `npm run walks`. One file: `npm run walks -- greeting`. One form: `npm run walks -- greeting --project "phone, dark"`.
- On a computer of your own, once before: `npx playwright install chromium`. In the agent's container the browser is there already.
- They run on Linux and macOS, and need `bash`. They are not part of `npm test`.
- On GitHub every push runs them, shared out over four machines (`.github/workflows/walks.yml`). The check named `walks` stands for all of them.

## Adding a walk

```ts
import { expect, walk } from './walk.ts';

walk('what a person does, in one sentence', async ({ page, app, everyScreen }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('…');
  await everyScreen.holds();
});
```

- `page` is the browser. Find things as a person does: by their role and their words.
- `app` is the window with `npm start`, with new records for each walk. `app.type('away', /records are away/)` types there and waits for the answer.
- `signInAs(context, app.address, 'amina@example.com')` from `people.ts` signs the browser in, before the page is opened. Nobody who is not signed in sees a screen. Signing in as a person does it is tried in `sign-in.walk.ts`.
- The walks through the trial version stand in `trial.walk.ts`, which starts it in the place of the usual app.
- `everyScreen.holds()` is called in each form the walk brings the screen into. It runs once more by itself at the end.
- An answer the walk provokes itself, such as 503 while the records are away, stands inside `everyScreen.expecting(...)`.
- A question the walk breaks off itself goes through `losesOne` in `lost.ts`. The browser tells of it a moment later, and a walk that does not wait for that is red by chance.
- `everyScreen.chooses('light')` says that the walk has changed the face. From then on the page has to show that one.
- A walk waits until the page is whole (`everyScreen.holds()`) before it reloads or leaves it. The browser breaks off what is still on its way, and that is red.
- Never a fixed waiting time, and never a second try. A walk that fails once is red, and its cause is found.
- Made-up information alone: the project is public, and so are the pictures.

## What every screen must hold

It is written once, in `every-screen.ts`:

- nothing is wider than the screen (the phone is 360 points wide);
- no error is thrown, and none stands in the browser's console;
- no request fails or is refused;
- the page is not white, and shows the face the person has chosen, light or dark;
- all words can be read against their background: 4.5 to 1, and 3 to 1 for large ones.
  The theme's accent is fainter than that in the light face. Only a title may use it so, and the page you are on in the menu while its tint or its bar stands beside it, as the theme has it.
  The theme's main button may have its white words on the accent, and nothing else may.

`every-screen.walk.ts` puts each of these faults into a good page and checks that it is found. A new rule gets its fault there.

On GitHub a walk that is left out (`skip`, `fixme`) makes the run red, and is named. `left-out.ts` looks for them, and `faults/` holds the walks that try it.

## When a walk is red

`apps/web/test/walks/results/` has a folder for each red walk: `test-failed-1.png` is the picture, `what-was-said.txt` is what the page and the app said.
On GitHub: open the run, and download `red-walks-…` under "Artifacts". It is kept for 14 days.

## How the app is started and stopped

`keeper.ts` runs `npm start` beside the walk, in a folder of its own. When the walk ends or is broken off, its input closes, and it stops the app and removes the folder.
`npm` passes "stop" only to the shell it started. Where `sh` does not give its place to the app, as on Ubuntu, that shell ends and the app runs on.
So the keeper lets `npm` use `bash`, which does. `exec` in `package.json` would do the same, but `npm start` would then fail on Windows.
When something is still running after that, it is ended by force and the walk is red.
