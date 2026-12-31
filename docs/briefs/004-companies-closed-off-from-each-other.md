Step 4: Companies closed off from each other

Build: Madav HR, stage 1, company and people. Its status file: `docs/status.md`.

## 1. Why

Step 4 of the plan, `docs/plan/004-companies-closed-off-from-each-other.md`. It is the promise the whole product rests on: one leak would end the trust of every customer.
Read that step, "What is always true" in `docs/blueprint.md`, `docs/adr/0003-many-companies-one-app.md`, `docs/reference/README.md` and its pages on the records and on faults. No other step.

## 2. What the owner will see

- Little on the screen: there is no sign-in yet. In `npm start`, two made-up companies are there, and one can be chosen as if somebody of that company had signed in.
- On GitHub, a check that lists every door it tried from the wrong company, and that all were shut.

## 3. What to build

- PostgreSQL itself refuses: row level security on every table that belongs to a company, forced, so that it also binds the owner of the table. Read the current documentation of PostgreSQL 18, never memory.
- The app asks the records with a role of its own that owns no table, is no superuser and cannot step around row level security. The changes run with another role. Both addresses are settings. When the app's role could step around it, the server refuses to start and says why.
  On a hosting service the roles may have to be made by hand: say in `docs/reference/records.md` which orders make them, and what `npm start` does for itself.
- Which company it is, is told to PostgreSQL for one transaction only, never for a connection: a connection from the pool must not carry it to the next person. No company told: nothing is seen and nothing is written.
- One way in `packages/records` to ask for a company, and no way to ask without one but for a short, named list of things that belong to no company, such as the greeting, the notes about faults and the list of changes.
- The table of the companies, with a made-up few. A line points to its company through a key that cannot be guessed. A line of one company can never point to a line of another: PostgreSQL holds this too, by keys that carry the company.
- What a stranger sees: something of another company and something that does not exist give the same answer, "This page does not exist", also in time and in the text of a fault. A unique rule never tells one company that another uses a value.
- The check (`packages/records`): it goes through every table and column PostgreSQL knows, not through a list somebody keeps. A table that does not say to which company it belongs, and is not on the short list with its reason, is red. So is one without row level security, forced, or whose rule lets more through, and any view or function that steps around it.
- The check of doors (`apps/server`): it goes through every address the server really has, as a person of one company with keys of the other. An address it does not know how to try is red. It prints each door it tried.
- The check for safe changes refuses roles and policies until now. Teach `packages/records/src/safe.ts` the few forms this needs, and nothing more, with tests: a policy may be added, never loosened or taken away in one go.
- Somebody who works for two companies sees one at a time. Prepare it in the records: the company is chosen for each question, never kept for a person.
- True afterwards: the parts' own `CLAUDE.md`, a page `docs/reference/companies.md` that tells a later step what a new table and a new address need, with its line in `docs/reference/README.md`.

## 4. What not to do, and who else is in these files

- No sign-in, no setting up of a company, no rights inside a company, no places or teams. In the real app no company is known until there is a sign-in: nothing of a company is shown. Choosing one is possible in `npm start` alone.
- Files, searches, figures and backups do not exist yet. The page says what each has to do when it comes.
- Nobody else works on the records now.
- `CLAUDE.md` and `AGENTS.md` at the top, `docs/status.md`, `docs/plan/`, `docs/decisions.md` and the report are not yours.
- The repository is public: made-up companies and people alone, and no secret.

## 5. The checks

- `npm run types`, `node tools/check-shape.mjs`, `node --test "<part>/test/*.test.ts"` for each part you touched, all walks, and the trial of the changes.
- A check that fails without it for each line of "Good looks like" and "Ifs and buts".
- Many questions of two companies at the same time through one small pool, some of them failing or broken off in the middle: none ever sees the other.
- Take each guard away once, one at a time, and show that a check turns red: the policy, its force, the role, the company of a line, a door.
- The change runs on the records of `main`, and the app of `main` still answers on them.
- Then push. Every run on GitHub has to be green on your last commit.

## 6. The report

To the coordinator, session_013KVeDjp88mLmyDa3tG8cfd, with `send_message`, ten lines at most: how to try it, the checks with their counts, what was red and what you did about it, and what is broken, unfinished or not checked.
The details go into the pull request, titled "Step 4: Companies closed off from each other". Open it as a draft, and mark it ready when the checks pass.

## 7. The model

`claude-opus-5-6` at `xhigh`. Far more than the least: this is the one step whose mistake nobody could forgive, and every later table leans on it.
