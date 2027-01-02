# The log of who did what

Each important act in a company is one line: who, what, when and for whom. It stands in the records, beside what it speaks of, and belongs to the company.
It is something else than the server's log (`apps/server/src/log.ts`), which speaks of the program alone.

## How a step writes a line

1. **The kind.** A line in `logKinds` in `packages/shared/src/log.ts`, and its words in `wording.log.kind`. The page, its search and the server know it by that alone.

   ```ts
   'bank-account-changed': { by: 'person', forWhom: true, fields: {} },
   'rights-changed': { by: 'person', forWhom: true, fields: { role: oneOf(['hr', 'manager']) } },
   ```
2. **The act.** In `packages/records`, it is done through `actingIn(within, company)`, never through `within` alone:

   ```ts
   const act = actingIn(within, company);
   changeBankAccount: (who, forWhom, account) => act({ kind: 'bank-account-changed', who, forWhom }, async (ask) => {
     await ask('update pay set account = $1 where person = $2', [account, forWhom.id]);
   }),
   ```
3. **What the line has to say more**, where the kind has fields, goes into `LineOf` in `apps/web/src/log.tsx`, with words of `wording.log`.
4. **When it fails**, the rules answer that nothing was done, and the page says `wording.log.notDone`: try again. `changeLogKeep` in `packages/rules/src/log.ts` is the example.
   One fault is another: the records went away in the very moment of keeping it (`maybeKept`), or the answer never reached the page. Then nobody knows, nobody says "nothing was changed", and the page asks what holds. It says that nothing was done only when a second answer, 5 seconds later, agrees: the server can still have been at work.
   **The one way for that is `press` in `apps/web/src/press.ts`**: it is handed how to ask what holds, and how to see there that the press was done. The places and teams and the questions of a new company use it. The log's own page and the settings are older and have their own.

- The act and its line are one transaction. The line is written at the very end by itself, and both are kept, or neither.
- The line can be made from what the work has found: `act((found) => …, work)`. `undefined` says that nothing was done, and nothing is written. An act that is several things at once, as making a company, gives back a list.
- `who` and `forWhom` are a key and the name as it is now. A name that is changed later stays in the line as it was, and the search finds both.
- Two that change the same thing at once wait for each other before either reads it, as `changeLogKeep` does. Otherwise a line says of the second what was before the first.
- A look counts as an act too: reading a hidden number goes through `act`, so that nobody sees it without a line.
- **A kind that was used once stays for good**, with its fields: older lines have it. The same holds for a choice of `keepMonths`.

**A value never stands in it.** The line says that the bank account was changed, and not the number. So there is no field for a free text or for a number somebody typed: a field is one of a few words of ours (`oneOf`), a time (`aTime`), or a key (`aKeyOf`).
**A kind may carry a key only where the act is about a place, a team or a legal company**, or gives somebody another one. Such a key is made by the app and is no value. Otherwise nobody could say later which team was closed. Never the key of a person in a field: for them there are `who` and `forWhom`.

- `aKeyOf('team')` says what it points to, and `aKeyOf('part')` that the field `part` says it. With `true` behind it, the line can say that there was `none`. The fields are called `key`, `was` and `is`.
- `keysStand` in `src/part-names.ts` looks each one up in the same work. What is not there in this company is refused, and the act with it. PostgreSQL cannot hold a key inside a field, and it does not have to for longer: none of these is ever deleted.
- The page gets the name of today, the one from when the line was written where that is another one, and for a new name the one before. The key itself does not leave the server.
- A line that somebody has put in by hand, with something else in the place of a key, is shown without a name. It never keeps the log from opening.

What is not in the list of the kind is refused, and with it the act. In a name, five digits or more are made unreadable instead, because the act still needs its line.

## What guards it

The tables came with `0004-log.sql`: `log` (the lines), `log_book` (where a company's chain begins and ends), `log_person` (the names the lines speak of), `log_keep` (how long it is kept).

| Who tries to change a line or take one out | What happens |
|---|---|
| The app's role | It has no right to change one. A guard refuses every removal but the one by the rule |
| The owner of the tables, by any order that writes | The same guard refuses it. It can also take the guard itself away, as it can change every table. The trial refuses a change to the records that does this |
| A superuser of PostgreSQL | It is refused as well, until they switch the guard off. Then nothing in PostgreSQL holds them |

A guard is a small program behind a trigger. It also gives each line its number, its time and its mark, whatever was handed in: nobody writes a line for yesterday.

**The marks.** Each line carries a mark made from all that stands in it and from the mark of the line before. `checkLog()` works all of them out anew, and names the first line that was changed, or before which one is missing: in the middle, at the beginning, at the end, or all of them.
It also looks at what stands beside the lines: that the name of everybody they speak of is there, that no name is there without a line, and that how long the log is kept is what the last line about it says (`broken` is then `keep`).
The time in the book has to be that of the newest line, and no time may lie ahead of the clock by more than a minute. Otherwise somebody has set it by hand, and the next line would carry it.
The server does this once a day for each company in use. When something is found, the alarm `information-at-risk` is raised at the place `log`, and the page of that company says where. The server's log names no company. The alarm is taken back when a later check of the same running server finds the log whole.

**What a superuser, or the owner of the tables without the guards, could still do, and the check alone does not see:**

- change a line, work out every mark after it anew, and write a fitting end into `log_book`;
- cut off the newest lines and set `log_book` back to the one before them, where the names in them stand in older lines too;
- take away everything of a company's log: the lines, the book, the names and how long it is kept.

Each is seen only by comparing with **a mark kept elsewhere**, where they cannot reach: `checkLog()` gives back the number and the mark of the newest line for that. A line keeps its mark for good, so an older backup shows it too. The step about backups, step 61, can keep these marks.
The addresses of the superuser and of the owner are given to nobody but the app.

**For backups**: one that is taken whole brings the guards and the marks back as they were. Lines that are put in one by one get new numbers and marks, unless a superuser switches the guards off for it. After every bringing back, `checkLog()` is asked.

## How long it is kept

Two years at first (`FIRST_KEEP`), then what the company chooses. PostgreSQL holds the rule itself:

- Longer counts at once. Shorter than what holds now counts after 30 days, whatever day is handed in. Until then the older time holds, and choosing it again takes the wish back.
- Only lines from the old end go, and only those older than the time that holds now. In the same moment PostgreSQL writes the line `log-removed`: from when to when, how many, the last number, and the rule.
- The book keeps the mark of the last line that went, so the chain holds over a removal.
- A name goes with the last line that speaks of it.

The change is a line, and a note stands on the page until the day has come. In the trial version that day can be moved: what the page says follows it, and the log itself goes by the clock (`docs/reference/online.md`).
When it is made shorter, the owner of the company gets an email, which is put on the list in the same transaction.
The owner is the first person of the company: `docs/reference/setting-up.md`. `ownerOf` of `startServer` takes their place in tests.
`apps/server/src/log-keeping.ts` asks for the removal once a day, 10,000 lines at a time.

## The page

`/log`, in no menu. It shows the newest lines first, 50 at a time, and gets more as one goes down. The search takes a part of a name (of who did it, or for whom), a day where the person is, and a kind.
Every search goes down one index from its newest line and stops when it has enough. So it does not get slower with the years: with two million lines each took under 0.2 seconds (`packages/records/test/log-many.test.ts` prints them).

It is shut in the real app: the doors `/api/log` and `/api/log/keep` answer 404 unless the setting `LOG_PAGE` is `on`, and also while nobody is signed in.
With the setting, the first person of the company alone sees it. **The step about rights** puts the right to see it in the place of both, and the page into the menu.

Signing in, signing out, signing out everywhere, and a wait after five wrong codes are lines: `docs/reference/signing-in.md`. In `npm start`, `check` and `forge` are for trying the log.

## Many at once

Whoever writes a line holds the end of their company's chain until the act is kept, a few thousandths of a second. The others of that company wait for it, and those of other companies do not.
So the line comes last, and nothing slow is done after it. Who waits longer than an answer may take (3 seconds) is told to try again. 400 acts at once took about half a second.
An import that writes a line for each person can write 2,000 in one act in under half a second.

A new column of `log` would not be in the marks of the lines. What a line has to say more is a field of its kind.

## The limits

- **Old lines of a company that nobody uses stay until somebody does.** The app's role cannot list the companies, and that is meant so. So the server removes old lines, and checks the marks, for each company somebody has used since it started.
  Step 76, work that runs by itself, settles where the list comes from, and takes this over.
- Where the right to temporary tables was not taken from the app's role (`docs/reference/records.md`, "The two roles"), whoever asks with that role by hand could make a trigger of their own, and through it write a false line `log-removed` or move the book. The app says in its log that the right is still there. No question of the app itself can do it.
- At which line a log is broken is known to the running server alone, until its next check.
- What a superuser can do unseen stands above, under "The marks".
