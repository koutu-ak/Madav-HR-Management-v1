Step 59: A place where you try the app

Build: Madav HR, stage 1, company and people. Its status file: `docs/status.md`.

## 1. Why

Step 59 of the plan, `docs/plan/059-a-place-where-you-try-the-app.md`. The owner sees every step for real, on a phone, and updating is practised from the first day.
Read that step, decision 30, "What is always true" in `docs/blueprint.md`, and `docs/reference/README.md` with its pages on the records, companies, faults and walks. No other step.

## 2. What the owner will see

- One link that stays the same. It asks for a name and a password, and then the newest version is there, with made-up companies, and says that it is a trial.
- After a merge that is green, the new version stands behind it by itself.
- A page to read, in plain words, that leads through the few clicks at Render.

## 3. What to build

- The settings for Render as a file in the repository, `apps/server/render.yaml`, never at the top: Render lets one name its path. One web service, the smallest that is always on, and one PostgreSQL 18, the smallest paid one; both in the same region, in the United States. It deploys `main` only when the checks on GitHub have passed.
  Read Render's current documentation for every field, never memory. Name in the pull request each page you read and each you could not. What costs money stands in the file with its price as a comment, and nothing that costs more is added.
- Building: Node.js 26, the page in its real form. With `NODE_ENV=development` in the shell `buildPage` makes React's development version: force the real one, and test it.
- The records: the two roles of `docs/reference/records.md`. The owner's role is the one Render makes. The app's role is made by a program that runs before each new version starts, can run twice, and takes its password from a setting Render makes up by itself. Nobody types an order into a database by hand.
  Both addresses go straight to PostgreSQL, never through a pooler.
- A new version that does not start: the old one stays. The health door for this says that the app runs, not that the records are reached, or an outage of the records would stop an update that mends it.
  After each merge a workflow on GitHub asks the link for its version, and is red when the new one is not there within 15 minutes: that is how the coordinator is told. So a door says which commit runs, and nothing else. Before there is a link, the workflow says so and is green.
- Back one version with one press: Render's own. Show by a test that the version before runs on the newer records (`docs/reference/records.md`), and say what the press does not bring back.
- The lock in front of all of it, until signing in exists: names and passwords the owner types into Render's own form, never into the repository or a chat. Without that setting the trial version answers nobody. Wrong tries are slowed down. Only the health door and the version door are open. It is made so that step 2 can take it away.
- The trial version: made-up companies and people, put in once; the page for us, the log and the trial pages are switched on; a quiet line on every screen says that it is a trial with made-up people. It is told apart from the real app by one setting. Without it, none of this is there.
- The day can be moved forward in the trial version, and back to today. The app takes its day from one place, in the records and in the server, and the real app cannot move it, by any setting or question. What is there already (the log and its keeping time) follows it where that is safe: say what does not.
- The page for the owner, `docs/pages/trying-the-app.md`, by the skill `status-report`, "A page to read": what to press at Render, in numbered steps with the words that stand there; what it costs; how to go back one version; how to stop it and pay nothing more. The owner is new to all this. Where you could not see Render's own words, say so instead of guessing.
- True afterwards: the parts' own `CLAUDE.md`, a page `docs/reference/online.md` with its line in `docs/reference/README.md`, and `README.md`.

## 4. What not to do, and who else is in these files

- No account, no payment, no key: the owner does that in person, and never through a session. So you cannot see it run at Render. Build and start it here exactly as the file says, with an owner role that is no superuser, and say what stays unproven until it is there.
- No signing in, no backups, no address of our own.
- Step 75 runs at the same time. It has the list of emails, their form and page, and change number 0005. If you need a change, yours is 0006. Merge `main` once more right before the end.
- `CLAUDE.md` and `AGENTS.md` at the top, `docs/status.md`, `docs/plan/`, `docs/decisions.md`, the report and `tools/` are not yours.
- The repository is public: no password, no address of the records, and no name of a person.

## 5. The checks

- `npm run types`, `node tools/check-shape.mjs`, `node --test "<part>/test/*.test.ts"` for each part you touched, all walks, and the trial of the changes.
- A check that fails without it for each line of "Good looks like" and "Ifs and buts" that can be tried here. Among them: a new version that does not start, the version before on newer records, every door behind the lock with no name, a wrong one and a right one, the trial setting missing, and the day moved in the real app.
- Then push. Every run on GitHub has to be green on your last commit.

## 6. The report

To the coordinator, session_013KVeDjp88mLmyDa3tG8cfd, with `send_message`, ten lines at most: how to try it, the checks with their counts, what was red and what you did about it, and what is broken, unfinished or not checked.
The details go into the pull request, titled "Step 59: A place where you try the app". Open it as a draft, and mark it ready when the checks pass.

## 7. The model

`claude-opus-5-6` at `high`. More than the least, because it is the first thing that stands on the open internet, and it cannot be tried there before the owner has pressed.
