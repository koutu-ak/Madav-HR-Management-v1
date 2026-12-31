Step 56: The base of the app

Build: Madav HR, stage 1, company and people. Its status file: `docs/status.md`.

## 1. Why

Step 56 of the plan, `docs/plan/056-the-base-of-the-app.md`. It is the ground every later step stands on. Stability comes before everything else.
Read that step, "What is always true" in `docs/blueprint.md`, and decisions 25 and 26. No other step.

## 2. What the owner will see

- `npm start`, on a computer with Node.js and nothing else, starts everything and prints one address.
- That address shows a greeting that comes from the records. Change it in the records, and the page shows the new one after a reload.
- With the records away, the page says so in plain words and tries again by itself. When they are back, the greeting returns without a reload.

## 3. What to build

Five parts, each in the project's shape (`CLAUDE.md`, `package.json`, `src/`, `test/`), used by others only through `src/index.ts`. Follow `packages/core` and `apps/main` as they stand today.

- `packages/shared`: the wording in one place, and the form of what the server and the page send each other.
- `packages/records`: alone speaks to PostgreSQL. Plain SQL through `pg`, with values always passed as parameters. A connection pool, with a time limit on connecting and on asking.
- `packages/rules`: decides what is answered. It gets the records handed in, and knows neither Fastify nor SQL.
- `apps/server`: Fastify. Reads and checks its settings, puts the parts together, answers under `/api/`, and serves the built page. Closes cleanly when it is stopped.
- `apps/web`: React, built with Vite. One page with three forms: loading, the greeting, and "cannot be reached, trying again".

`packages/ui` is not built now. It comes with the frame of the app.

Also:

- The set-up example goes: `packages/core` and `apps/main`, with their tests. The step says so. Do not rebuild their function elsewhere.
- Settings come from the environment. One that is missing stops the server at the start, with its name in the message. The server alone never fills in a default for the address of the records.
- `npm start` is for trying: it starts a real PostgreSQL 18 by itself, puts made-up information in, builds the page, sets the settings and starts the server. The package `embedded-postgres` in its 18 line can do this. It is for trying and tests alone, never for real use.
  Its data stands in a folder git ignores. A second start keeps what was changed. It must also run as root, as in this container, where PostgreSQL refuses to run as root itself.
- A way to change the greeting that needs nothing more installed, written in `README.md`.
- The server starts and stays up also when the records are away. A lost connection never ends the process.
- The shape of the records is one small SQL file that can run twice without harm. Numbered changes are the next step's work: do not build them.
- Tests of the records run against a real PostgreSQL 18, never a stand-in, and are quick enough for the gate (`tools/gate.mjs`), which runs `npm test`.
- `.github/workflows/`: Node.js 26. Keep the names of the jobs, `checks` above all. Sessions run Node.js 22, so the code runs on both.
- `tsconfig.json`: extend it for `.tsx`. Loosen nothing in it.
- Versions: read the current documentation, never memory, and take the newest stable one. Seen on 31 December 2026: react 19.3, fastify 5.12, vite 8.4, pg 8.23.
- The page takes its colours, fonts and sizes from `design/house-theme/tokens.json`, and works in light, dark and on a phone. No colour is written by hand.
- True afterwards: `README.md`, `docs/reference/README.md`, and each part's own `CLAUDE.md`.

## 4. What not to do, and who else is in these files

- No signing in, no companies, no menu, no fault numbers, no browser walks. They are steps of their own.
- `CLAUDE.md` and `AGENTS.md` at the top, `docs/status.md`, `docs/plan/`, `docs/decisions.md` and the report are not yours.
- `design/house-theme/` is never edited.
- No real person's data and no secret: the repository is public. A password for the trying database is made at the start, or plainly marked as for trying alone.
- Nobody else works on this code now.

## 5. The checks

- `npm run types`, `node tools/check-shape.mjs`, and `node --test "<part>/test/*.test.ts"` for each part. Each needs its own checks.
- A check that fails without it for each line of "Good looks like" and "Ifs and buts": the greeting changes, the records are away and come back, two ask at once, a setting is missing.
- Look at the page yourself in light, dark and at phone width, in its greeting form and its "cannot be reached" form. Put the pictures' findings in the pull request; no picture files in the repository.
- The tests of the example disappear with it. Name them in the pull request under "Older checks that are red": the reviewer decides.
- Then push. The runs `parts` and `checks` on GitHub have to be green on your last commit. `checks` may be red for the removed tests alone.

## 6. The report

To the coordinator, session_013KVeDjp88mLmyDa3tG8cfd, with `send_message`, ten lines at most: how to try it, the checks with their counts, what was red and what you did about it, and what is broken, unfinished or not checked.
The details go into the pull request, titled "Step 56: The base of the app". Open it as a draft, and mark it ready when the checks pass.

## 7. The model

`claude-opus-5-6` at `high`. More than the least, because every later step stands on this one, and starting, stopping and losing the records are easy to get nearly right.
