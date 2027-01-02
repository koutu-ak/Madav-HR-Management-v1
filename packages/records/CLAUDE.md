# records

What this part does: it alone touches the stored information, in PostgreSQL 18.

- Other parts use it only through `src/index.ts`, its front door. No SQL stands anywhere else.
- Plain SQL through `pg`. A value is always handed over as a parameter, never put into the text of a question.
- Every question goes through `ask` in `src/records.ts`, so that a fault of the records is known by its kind (`src/faults.ts`). Its text can carry what somebody typed: it is never written down.
- What belongs to a company is asked through `records.of(company)` alone, in `src/companies.ts`: one company, one transaction. PostgreSQL refuses everything else: `docs/reference/companies.md`.
- An act that has to be proved later goes through `actingIn` in `src/log.ts`, which writes its line in the same transaction. No other file writes into `log`: `docs/reference/log.md`.
- Who may sign in, which code holds and who is signed in stands in `src/sign-in.ts`. A key or a code never comes in here, only its mark: `docs/reference/signing-in.md`.
- Who has an account, where they work and who is signed in shows PostgreSQL only to who names them, by `src/named.ts`. A work that needs one hands it to `within` or `together`.
- An act that lets somebody in names the address with `naming`. No table that can be listed holds the key of an account, nor a mark by which another table is found.
- A company is made in `src/set-up.ts` alone, out of an invitation that holds (`src/holds.ts`). An invitation is made with the address of the owner, in `src/invitations.ts`. The settings, the first person and the list of what comes next: `src/settings.ts`. `docs/reference/setting-up.md`
- Places, teams, legal companies and who belongs where: `src/parts.ts`. Whoever gives one of them another name keeps the old one with `keepOldName`, `src/part-names.ts`: `docs/reference/places-and-teams.md`
- An email is put on the list with `putEmail` in `src/emails.ts`, inside the act that causes it. PostgreSQL writes its turn by itself: `docs/reference/emails.md`.
- A new table carries its company and is closed off in the change that makes it. `src/closed.ts` finds whatever is open. What belongs to no company is named there, with its reason.
- What holds on a day is asked with `timeIn` in `src/trial-version.ts`, never with `now()`: in the trial version the day can be moved. When something was written down keeps the clock. `docs/reference/online.md`
- `src/app-role.ts` makes the role of the app where a password is handed in. `src/made-up.ts` holds the made-up companies and people.
- The app asks with a role that owns nothing. The changes run with the owner of the tables: `docs/reference/records.md`.
- Every wait has a limit, and a lost connection never ends the process.
- The shape of the records changes only by a new numbered file in `src/changes/`. One that is merged is never edited. How to write one, and what is refused: `docs/reference/records.md`.
- Whoever adds a table or a column fills it in `src/made-up.sql`, with made-up information alone.
- Nothing is removed in one go: two safe goes. A name and a type stay for good. Both in the same page.
- `src/safe.ts` lets through a short list of simple forms. A new one is added there with a test, never by loosening an older one.
- `src/trial.ts` tries the changes against `main`. GitHub runs it as the check `records`.
- `src/trying.ts` starts a PostgreSQL for trying and for tests alone, with the package `embedded-postgres`. The server never calls it in real use.
- Tests run against that real PostgreSQL, never a stand-in, and always stop it in `after`.
- Its checks: `node --test "packages/records/test/*.test.ts"`
