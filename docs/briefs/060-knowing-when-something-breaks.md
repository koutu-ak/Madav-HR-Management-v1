Step 60: Knowing when something breaks

Build: Madav HR, stage 1, company and people. Its status file: `docs/status.md`.

## 1. Why

Step 60 of the plan, `docs/plan/060-knowing-when-something-breaks.md`. A fault nobody hears of stays.
Read that step, "What is always true" in `docs/blueprint.md`, and `docs/reference/README.md` with the pages on the records and on the walks. No other step.

## 2. What the owner will see

- When something breaks, the screen says it in one plain sentence, with a short number and what to do next.
- A page for us shows whether the screens, the rules and the records are well, and lists the faults, each once with a count.

## 3. What to build

- One way for every fault, in the server and in the browser: it gets a short number, its time and its place in the app, and is written down. The person gets the plain sentence with that number. Its wording stands in `packages/shared`.
- What may stand in a note is a short list of allowed things (number, time, place, kind of fault, count). Everything else stays out. Never the other way round, a list of what is forbidden.
  An error text from PostgreSQL can carry a value somebody typed, and an address can carry a name: neither is written down as it came.
- The same fault again: one note with a count, the first time and the last time. Two faults are the same by their kind and place, never by their text.
- Where the notes stand: in the records, by a numbered change as `docs/reference/records.md` says. When the records are away, the server keeps a limited number itself and writes them once the records are back. When there is no room, the app works on.
- The browser sends its faults to the server. That door has a limit on size and number, and takes nothing it does not know: anybody can reach it.
- A door for machines that says whether the app runs, and one that says whether the records are reached. They tell nothing else.
- The page for us. There is no sign-in yet, so the real server hands it out only when a setting switches it on, and `npm start` does that. A missing setting means off. Say this in the part's `CLAUDE.md`, so that the step about rights takes it over.
- Serious things: the app is down, a backup fails, information is at risk. Build the one place where such an alarm is raised, once for each case and not again until it is over. It is shown at the top of that page.
  Sending it by email comes with step 75, which brings the emails. Leave a clear door for it, and build no sending.
- Seen in step 56: a lost connection writes a very long line with the inside of the connection into the server's log (`apps/server/src/server.ts`). It becomes one short line.
- True afterwards: the parts' own `CLAUDE.md`, a page `docs/reference/faults.md` on how a later step reports a fault, with its line in `docs/reference/README.md`.

## 4. What not to do, and who else is in these files

- No tool or service from outside that receives our faults. No log of what people did. No backups.
- Step 1 may run at the same time. It has the frame, the addresses of the page and `packages/ui/`. Touch `apps/web/` only for the sentence with its number, the sending of faults and the page for us, and merge `main` as soon as step 1 is on it.
- `CLAUDE.md` and `AGENTS.md` at the top, `docs/status.md`, `docs/plan/`, `docs/decisions.md` and the report are not yours.
- The repository is public: made-up information alone, and no secret.

## 5. The checks

- `npm run types`, `node tools/check-shape.mjs`, `node --test "<part>/test/*.test.ts"` for each part you touched, and all walks.
- A check that fails without it for each line of "Good looks like" and "Ifs and buts". Among them: a made-up name and pay are put into a question that fails in PostgreSQL, in the address and in a fault from the browser, and are then found neither in the notes nor in the server's log.
- A thousand times the same fault gives one note with the right count, also when they come at once.
- A walk: a fault caused on purpose shows its number, and the page for us lists that number.
- Then push. Every run on GitHub has to be green on your last commit.

## 6. The report

To the coordinator, session_013KVeDjp88mLmyDa3tG8cfd, with `send_message`, ten lines at most: how to try it, the checks with their counts, what was red and what you did about it, and what is broken, unfinished or not checked.
The details go into the pull request, titled "Step 60: Knowing when something breaks". Open it as a draft, and mark it ready when the checks pass.

## 7. The model

`claude-opus-5-6` at `high`. More than the least, because private information leaks most easily through notes about faults.
