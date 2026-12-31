Step 57: Changing the records safely

Build: Madav HR, stage 1, company and people. Its status file: `docs/status.md`.

## 1. Why

Step 57 of the plan, `docs/plan/057-changing-the-records-safely.md`. A change to the shape of the records is the most common serious failure of a business app.
Read that step, "What is always true" in `docs/blueprint.md`, and `docs/reference/README.md`. No other step.

## 2. What the owner will see

- One command prints the list of changes: number, name, and when each ran, or that it has not run yet.
- On GitHub, a pull request with a change that would lose information is red, and says why in plain words.

## 3. What to build

All in `packages/records`, and what `apps/server` needs to call it. Follow `packages/records/src/records.ts` as the example.

- Each change is one numbered SQL file in `packages/records/src/changes/`. Today's `shape.sql` becomes the first. It has to pass over a `.trying` folder that has the greeting already, and keep it.
- A list inside the records says which change ran, when, and with what content. A change runs in one transaction together with its line in that list: whole, or not at all.
- Two copies that start at once: one runs the changes, the other waits, with a time limit, and finds them done. Use a lock of PostgreSQL itself.
- A change that has run and was edited afterwards, a number twice, or a gap: refused, with the name of the file.
- The records are newer than the app, because the version before was brought back: that is no fault, and the app runs.
- The real server (`apps/server/src/main.ts`) now runs what is missing at its start. Until now only `npm start` gave the records their shape.
  It still starts and stays up while the records are away, and runs the changes once they are back. Until they have run, the page says what it says today when the records are away.
  A change that fails is written to the server's own log with its file name. The app goes on with the shape it had.
- Waiting for a lock on a table has a limit, so that a change never holds everybody up.
- The check for a change that throws information away: dropping or renaming a table or a column, a narrower type, emptying or deleting, and a new rule that existing lines may break. It is red and says why.
  The two safe goes: first the app stops using it, in one merged version; a later change then removes it, and names the change that began it. Write this down so that a later worker needs nothing else.
  Do not trust the reading of the SQL alone: also run the change on filled records, and compare what was there before with what is there after.
- The trial on GitHub, in a workflow file of its own, `.github/workflows/records.yml`: every change on empty records; on records filled by the version on `main`; and the app of `main` still answering on the new shape.
- A set of made-up information for the filled trial, easy for each later step to add to. A table that nothing fills is refused by the check, so that no step forgets it.
- True afterwards: `packages/records/CLAUDE.md`, a page `docs/reference/records.md` with its line in `docs/reference/README.md`, and "Running it for real" in `README.md`.

## 4. What not to do, and who else is in these files

- No tool or package from outside for this: plain SQL and `pg`. If you find a strong reason against that, ask the coordinator first.
- No companies, no closing off, no backups. They are steps of their own.
- Step 58 runs at the same time. It has `package.json`, `package-lock.json`, `apps/web/` and its own workflow file. Leave those alone. In `README.md` touch only "Running it for real".
- `.github/workflows/checks.yml` and `parts.yml` stay as they are.
- `CLAUDE.md` and `AGENTS.md` at the top, `docs/status.md`, `docs/plan/`, `docs/decisions.md` and the report are not yours.
- The repository is public: made-up information alone, and no secret.

## 5. The checks

- `npm run types`, `node tools/check-shape.mjs`, and `node --test "<part>/test/*.test.ts"` for `packages/records` and `apps/server`.
- A check that fails without it for each line of "Good looks like" and "Ifs and buts", among them: a change that breaks off in the middle leaves nothing, and two starts at once run it once.
- The tests of the time limits in `packages/records` hang when a limit is taken out, instead of failing. Give them a limit of their own.
- Show it red on GitHub too: a throwaway commit on your branch with a change that drops a filled column, the run it made, then the commit that takes it back. Link the red run in the pull request.
- An older check that has to change is left red and named, as the skill `check-step` says.
- Then push. `parts`, `records` and `checks` on GitHub have to be green on your last commit.

## 6. The report

To the coordinator, session_013KVeDjp88mLmyDa3tG8cfd, with `send_message`, ten lines at most: how to try it, the checks with their counts, what was red and what you did about it, and what is broken, unfinished or not checked.
The details go into the pull request, titled "Step 57: Changing the records safely". Open it as a draft, and mark it ready when the checks pass.

## 7. The model

`claude-opus-5-6` at `high`. More than the least, because a mistake here loses information, and two starts at once are easy to get nearly right.
