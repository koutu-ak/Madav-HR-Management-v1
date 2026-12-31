Step 63: The log of who did what

Build: Madav HR, stage 1, company and people. Its status file: `docs/status.md`.

## 1. Why

Step 63 of the plan, `docs/plan/063-the-log-of-who-did-what.md`. "No history or proof" was one of the owner's four problems. It is also how a break-in is found.
Read that step, "What is always true" in `docs/blueprint.md`, and `docs/reference/README.md` with its pages on the records, companies, faults, screens and walks. No other step.

## 2. What the owner will see

- In `npm start`, as one of the made-up companies, a page with the log: who, what, when and for whom, the newest first, searched by person, by day and by kind.

## 3. What to build

- A table of the log that belongs to a company, by all the rules of `docs/reference/companies.md`. A line says who did it, what kind of act it was, when, and for whom. Who and for whom are keys, with the name as it was then.
- Nobody changes or deletes a line, not even we: PostgreSQL refuses it to the app's role and to the owner of the tables. Say plainly in the reference page what a superuser of PostgreSQL could still do, and how it would be noticed: each line carries a mark made from the one before it, and a check finds a line that is missing or was changed.
- One way to write a line, from inside the same transaction as the act itself: the act and its line stand or fall together. When the line cannot be written, the act does not happen, and the person is told to try again.
- The kinds of act stand in one list, with their wording in `packages/shared`. A later step adds its kind there. A value itself never stands in the log: "changed the bank account", not the number. A kind says which fields it may carry, and everything else is refused.
- How long it is kept: each company's own setting, 2 years at first. Older lines go by themselves, by that rule alone, and what was removed (from when to when, how many, by which rule) is itself a line. The chain of marks holds over a removal.
  Made shorter, it counts only after 30 days, and the owner is told: a line in the log and a note on the page now, the email comes with step 75.
- The page: search by person, by day and by kind; the newest first; more lines as one goes down. With 2 million lines it opens in under a second. Show the measure.
- There is no sign-in yet. In `npm start` a made-up person of the chosen company acts, and the page is there. In the real app the page is shut until the steps about signing in and rights open it, as `/watch` is; say so in the part's `CLAUDE.md`.
- To have something in it now: choosing a company in `npm start` stands in for signing in, and changing how long the log is kept is a real act.
- True afterwards: the parts' own `CLAUDE.md`, a page `docs/reference/log.md` that tells a later step how to write a line, with its line in `docs/reference/README.md`.

## 4. What not to do, and who else is in these files

- No history of a job or pay, no sign-in, no rights, no export of the log.
- Another step may run at the same time. The coordinator tells you which, and which files are its own.
- `CLAUDE.md` and `AGENTS.md` at the top, `docs/status.md`, `docs/plan/`, `docs/decisions.md` and the report are not yours.
- The repository is public: made-up people alone, and no secret.

## 5. The checks

- `npm run types`, `node tools/check-shape.mjs`, `node --test "<part>/test/*.test.ts"` for each part you touched, all walks, and the trial of the changes.
- A check that fails without it for each line of "Good looks like" and "Ifs and buts". Among them: a line changed or taken out by hand as a superuser is found by the check of the marks; many acts at once keep the chain whole and do not hold each other up for long.
- A made-up number put into every field of an act is not found in the log.
- Then push. Every run on GitHub has to be green on your last commit.

## 6. The report

To the coordinator, session_013KVeDjp88mLmyDa3tG8cfd, with `send_message`, ten lines at most: how to try it, the checks with their counts, what was red and what you did about it, and what is broken, unfinished or not checked.
The details go into the pull request, titled "Step 63: The log of who did what". Open it as a draft, and mark it ready when the checks pass.

## 7. The model

`claude-opus-5-6` at `high`. More than the least, because the log is proof: a hole in it would be found only when it is needed.
