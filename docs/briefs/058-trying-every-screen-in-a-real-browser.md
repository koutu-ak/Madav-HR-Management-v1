Step 58: Trying every screen in a real browser

Build: Madav HR, stage 1, company and people. Its status file: `docs/status.md`.

## 1. Why

Step 58 of the plan, `docs/plan/058-trying-every-screen-in-a-real-browser.md`. Tests of single parts can all be green while the screen does not work.
Read that step, "What is always true" in `docs/blueprint.md`, and `docs/reference/README.md`. No other step.

## 2. What the owner will see

- On a pull request, a check named for the walks is green: the greeting page was opened on a computer and on a phone, in light and in dark.
- When a walk is red, a picture of the screen can be opened from that run.

## 3. What to build

- The tool is `@playwright/test`, under its free licence. Read its current documentation, never memory.
- The walks stand in `apps/web/walks/`, one file a subject, named `<subject>.walk.ts`. The first is the greeting page. They start the whole app as a person does, by `npm start` with a folder of their own, and press it from outside.
- Stopping `npm` by its own process id leaves the app and its PostgreSQL running, and the next start is then refused. Make sure a walk that ends, or is broken off, leaves nothing behind: mend it in `package.json` if it can be done there.
- Four forms, each walk in all of them: computer and phone, light and dark.
- What every screen must hold is written once, and each walk uses it: nothing is wider than the screen, no error in the browser's console, no request that fails unnoticed, the page is not white.
- The greeting walk: the greeting is there; another greeting in the records shows after a reload; the records go away and the page says so; they come back and it returns without a reload.
- No second try, on GitHub or here: a walk that fails once is red. No fixed waiting times; wait for what a person would see.
- One command at the top of the project runs all walks, and can run one alone. It is not part of `npm test`: the gate stays quick.
- A workflow file of its own, `.github/workflows/walks.yml`, on every push to a branch, with Node.js 26. The walks are shared out over several machines, and one last job with a fixed name says whether all of them passed.
  On red, the picture and what the page said are kept with the run for 14 days.
- In this container the browser is there already: launch it with `executablePath: '/opt/pw-browsers/chromium'` when that file exists, and never install one here. On GitHub the workflow installs the one that fits.
- How a later step adds its walk: a short page `docs/reference/walks.md` with its line in `docs/reference/README.md`, and a line in `apps/web/CLAUDE.md`.
- `README.md`: one short part on how to run the walks.

## 4. What not to do, and who else is in these files

- The screen itself stays as it is. A fault you find in it: report it, and mend it only where the walk cannot pass without it.
- No comparing of pictures point by point, no other browsers, no counting how many people it bears.
- Step 57 runs at the same time. It has `packages/records/`, `apps/server/` and its own workflow file. Leave those alone. `package.json` and `package-lock.json` are yours. In `README.md` leave "Running it for real" alone.
- `.github/workflows/checks.yml` and `parts.yml` stay as they are.
- `CLAUDE.md` and `AGENTS.md` at the top, `docs/status.md`, `docs/plan/`, `docs/decisions.md` and the report are not yours.
- The repository is public, and so are the pictures of its runs: made-up information alone.

## 5. The checks

- `npm run types`, `node tools/check-shape.mjs`, `node --test "apps/web/test/*.test.ts"`, and the walks themselves.
- A check that proves the guard: a page made too wide for the phone, and a page that throws an error, are each found red.
- Show it red on GitHub too: a throwaway commit on your branch that breaks the page, the run with its picture, then the commit that takes it back. Link the red run in the pull request, and open the kept picture yourself.
- Run all walks ten times in a row before you report. Say how many failed, and find the cause of each.
- Then push. `parts`, the walks and `checks` on GitHub have to be green on your last commit.

## 6. The report

To the coordinator, session_013KVeDjp88mLmyDa3tG8cfd, with `send_message`, ten lines at most: how to try it, the checks with their counts and how long the walks take, what was red and what you did about it, and what is broken, unfinished or not checked.
The details go into the pull request, titled "Step 58: Trying every screen in a real browser". Open it as a draft, and mark it ready when the checks pass.

## 7. The model

`claude-opus-5-6` at `medium`, the least that is allowed: the tool is well known and the work is clear.
