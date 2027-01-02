Step 6: Ready-made roles and rights

Build: Madav HR, stage 1, company and people. Its status file: `docs/status.md`.

## 1. Why

Step 6 of the plan, `docs/plan/006-ready-made-roles-and-rights.md`. It works on the first day, and nobody sees what they should not. Every later step asks here whether somebody may.
Read that step, "What is always true" in `docs/blueprint.md`, and `docs/reference/README.md` with its pages on the records, companies, signing in, setting up, places and teams, the log, screens and walks. No other step.

## 2. What the owner will see

- A page where HR gives people their roles: HR, manager, employee, owner, payroll. One person can have several.
- Signed in as each of them, the menu and the pages show what that role may see, and nothing of the rest.
- A page that shows the table "who may do what" in plain words, as it really holds.
- On the settings, the switch "Managers see the pay of their team", off at the start.

## 3. What to build

- One table, in `packages/rules`, says who may do what: a right, in plain words, for each role, and over whom it holds: oneself, the people below one, the whole company. The server's doors, the records' questions, the screens and the checks all read this one table. What it does not name is not allowed.
- It names now what the next steps bring, so that they only use it: the work details, the emergency contact, the end of the trial period, address, birth date, family, ID numbers, pay, documents, the log, settings, places and teams, inviting, bringing in staff. Where a thing is not built yet, its right stands there and opens nothing.
- Roles belong to a person in a company, by the rules of `docs/reference/companies.md`. Several add up. Everybody who has an entry is an employee. Candidates have no entry and no role here.
- The first person of step 5 becomes HR, and `isFirst` goes: its doors ask the table. The one who made the company gets HR and owner, and it can be changed. Nobody is without one: the last HR person cannot give the role up or be taken out, also when two try at the same moment. PostgreSQL holds it.
- A manager is who somebody has as their manager. Until the Work tab (step 66) this is chosen on the page "who is where", as legal company, place and team are: today alone, built so that days can be added. No circle. "Below" goes through all levels.
  That somebody has people below them makes them a manager; the role is not given by hand.
- Asked anew with every question: a right taken away counts from the next press. A question that would show many people asks in the records for those one may see, never for all and then leaves some out in the page.
- What is not allowed looks like what does not exist: the same answer as for another company, in form and time. A page that is not allowed is not in the menu.
- The switch is a setting, off at the start, and changes the table for that company alone. A later step adds another switch the same way.
- Nobody gives themselves a right, and nobody says yes to their own offer, pay or leaving: the table can say "not for oneself", and the checks hold that it does where the blueprint asks it.
- The log: a role given or taken, the manager changed, the switch. The log opens for HR and the owner, in the real app too; the page for us (`/watch`) stays behind its setting, and no role of a company opens it.
- The made-up companies get people for each of the five roles, two levels of managers among them, and the page of the trial says who has which.
- True afterwards: the parts' own `CLAUDE.md`, a page `docs/reference/rights.md` that tells a later step how to ask, how to add a right and a switch, and what the checks then want, with its line in `docs/reference/README.md`, and the pages that speak of the first person.

## 4. What not to do, and who else is in these files

- No roles of a company's own (step 7), no record, no pay, no approvals, no invitations.
- The next change number is 0010, and it is yours. Another piece of work may run beside yours: the coordinator tells you which files are its own. Merge `main` once more right before the end.
- `CLAUDE.md` and `AGENTS.md` at the top, `docs/status.md`, `docs/plan/`, `docs/pages/`, `docs/decisions.md` and the report are not yours.
- The repository is public: made-up companies and people alone, and no secret.

## 5. The checks

- `npm run types`, `node tools/check-shape.mjs`, `node --test "<part>/test/*.test.ts"` for each part you touched, all walks, and the trial of the changes.
- The check of the doors goes through every door as each role, and compares with the table: allowed and open, or not allowed and shut. A door that names no right is red. So is a right in the table that no check has tried.
- A check that fails without it for each line of "Good looks like" and "Ifs and buts" that can be tried now. What needs the record (address, birth date) is held by the table, and named in the report.
- At the same moment: the last two of HR each give it up; a role is taken away while that person's act is on its way.
- The gate stays under its 150 seconds.
- Then push, with a commit of your own on the branch. Every run on GitHub has to be green on your last commit.

## 6. The report

To the coordinator, session_013KVeDjp88mLmyDa3tG8cfd, with `send_message`, ten lines at most: how to try it, the checks with their counts, what was red and what you did about it, and what is broken, unfinished or not checked.
The details go into the pull request, titled "Step 6: Ready-made roles and rights". Open it as a draft, and mark it ready when the checks pass.

## 7. The model

`claude-opus-5-6` at `xhigh`. Far more than the least: every later step asks this table, and one wrong line in it shows somebody's pay or address to the wrong person.
