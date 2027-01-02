# Status

Rewritten at every step, never added to. What it no longer needs moves to `docs/history/`.
One file a build: a second build has its own, `docs/status-<build>.md`, with these same parts.
It is for agents. The owner reads his own page, which takes "In one line" and "Waiting for the owner" from here (the skill `status-report`).

- The report's link: https://claude.ai/artifact/UUHyf45U9TFioEq63tSSgc
- The mock-up, with its files in `docs/materials/mock-up/`: https://claude.ai/artifact/SNff5MFkTAGtKH83TxMgA3

## In one line

The first ten steps are done: signing in, setting up a company, and companies that cannot see each other. Step 64, places and teams, is being built. Your clicks at Render are the next big step, and one choice about the waits after wrong codes is yours.

## Which build

Madav HR, the first version, stage 1: company and people. The owner, 31 December 2026: "I want build to start in new session as coordinator" (decision 24).

- 94 steps in six stages stand in `docs/plan/`. The app has a sign-in of its own (decision 28).
- The stages 2 to 6 are agreed and for Next. Each is read back to the owner before it begins.
- Stability comes before everything else (decision 15).
- The agent opens and merges pull requests itself, once they are reviewed, tested and green (decision 11). Going live waits for the owner's yes.
- The tests run on GitHub, not all of them in the session (decision 13): push, and read the runs `parts` and `checks`.
- The owner is new to Claude and likes plain words, short tables, a picture where it helps, and questions with choices, a few at a time.

## Who coordinates

session_013KVeDjp88mLmyDa3tG8cfd, on the branch `claude/coordinator-stage-1`, since 31 December 2026. The first coordinator of this build. At 60% of its context on 2 January 2027, not compacted yet.

## Merged

- Step 56, The base of the app: pull request #13, 31 December 2026.
- Step 58, Trying every screen in a real browser: pull request #15, 31 December 2026.
- Step 57, Changing the records safely: pull request #16, 31 December 2026.
- Step 1, The frame of the app: pull request #18, 31 December 2026.
- Step 60, Knowing when something breaks: pull request #20, 31 December 2026.
- Step 4, Companies closed off from each other: pull request #23, 31 December 2026.
- Step 63, The log of who did what: pull request #25, 31 December 2026.
- Step 75, Sending emails safely: pull request #28, 2 January 2027.
- Step 2, Signing in with a code by email: pull request #32, 2 January 2027.
- Step 5, Setting up a company: pull request #34, 2 January 2027. With it the first round of ten steps is done; all 244 walks were green on its last commit.

Found on the way: the gate stops `npm test` after 150 seconds, and all tests need about 140 on a quiet machine with step 64, 57 of them the log with two million lines. Beside a reviewer on the same machine it calls them failed, though none is.
  It is to be proposed to the owner: in a session the gate runs the parts that were changed, and GitHub runs all (decision 13).
Found on the way: `npm audit` names two moderate warnings in `@fastify/static` 11.0.0, with no newer version yet.
For the brief of step 76: the app's role cannot list the companies, so old lines of the log go, and its marks are checked, only for companies somebody has used since the start.
For the brief of step 61: only a mark of the log that is kept elsewhere shows a chain that a superuser worked out anew.

For the brief of step 76: sign-ins that have run out stay in the records until that account signs in again.
For the brief of step 6: the first person of a company alone opens its log, its settings and its list. The rights take the place of `isFirst` in `apps/server/src/server.ts`.

For the brief of step 14: a door that takes large files needs its own limit of time, and a long form keeps what was typed when the company changes.

## Running

- Step 64, Places and teams: branch `claude/step-64-places-and-teams`, brief `docs/briefs/064-places-and-teams.md`, session_013KVeDjDsbgVVrjY6EhYYxB, started 2 January 2027, 12:09 UTC. Change number 0009 is its own.
  Pull request #36: the review of commit ca55939 found two gaps (somebody let in while a legal company closes, one page that does not ask about an equal name).
  They are mended in 86cf17f. The second review found two small ones, a walk that is red by chance and a wrong key that closes the log, which the worker mends. The log carries the key of the team, place or legal company now.
- Step 59, A place where you try the app: merged with pull request #29. It is Done once it runs at Render, which the owner does now (decision 31), and the last lines are tried there.
  No worker holds it: a fault there gets a new worker and the branch `claude/step-59-a-place-where-you-try-the-app-2`.
  To look at with the first start: that the address of the records goes through no pooler, that its role may make roles, and that `arrival` finds the link (it reads it in `CLAUDE.md`).
  And how many doors stand before the app (`FRONT_DOORS` in `render.yaml`): `/watch` says whether the number is right.

## What comes next

Step 62, the password, once the owner has answered about the longer waits: both change the same place. Is it "longer waits and a link", step 2 goes back to Building, with a new worker on `claude/step-2-signing-in-with-a-code-by-email-2`.
Step 61, backups, once step 59 runs at Render. Step 6, the rights, once step 64 is merged; its brief is written.
The link goes into `CLAUDE.md` once the owner has sent it. "Build" there becomes `node apps/server/src/build.ts`. Both need an edit of a locked file, which waits for a press of the owner: do it alone, never with other work behind it.

Before every merge of a branch that changes the records: `main` is merged into it first and the runs are green after that. Two branches can carry the same change number and both be green.
Render takes a commit of `main` only when every check on it is green. So a branch is pushed only with a commit of its own on it, never as a bare copy of `main`: its next push would break off the checks that stand on that commit.

## The short list of the handover

(filled in at each handover, as the skill `handoff` says)

## Waiting for the owner

### 1. Make the place at Render where you try the app

It is time, as you decided: signing in is built. It takes about 15 minutes, costs 13.30 US dollars a month before tax, and only you can do it. Every press stands on the page "Trying the app at Render", in the list of pages to read. Then send the link, never the password.

### 3. The lock on main, which you switch on

You chose to switch it on. In the repository: Settings, then Branches, a rule for `main` that asks for a pull request and for the three checks named `checks`, `walks` and `records`.

### 2. Signing in, what holds off a stranger, and lets the right person in

Agreed is: five wrong codes, then the sign-in waits for 15 minutes. That leaves two weak spots. A stranger who tries day and night for a whole year has a chance of about 1 in 6 to guess a code of one person.
And a stranger can block somebody who signs in on a new phone or computer, for as long as the stranger goes on.

- **Longer waits, and a link in the email** (recommended). Each further wait for the same address is longer, up to a day, and the email also carries a link that opens the app on the device where it is pressed.
  For: guessing becomes nearly hopeless, and the right person always gets in. Against: one more thing in the email, and a little more to build.
- **Keep it as agreed**. For: simpler. Against: both weak spots stay until the second proof, step 3, which protects HR, the owner and payroll alone.

### 4. The first ten steps: approved?

The page "The first ten steps, and how to try them" says what to try and where. It needs your link at Render first.

- **All approved**, or **the numbers that are not**, with a word why. There is no hurry: the building goes on meanwhile.

### 5. The check at the end of each session

It runs all tests and stops after 150 seconds. They need about 140 now, and each step adds some. Soon it will call good work failed.

- **Test only the changed parts in a session, and everything on GitHub** (recommended). For: faster, and what you decided on 30 December (decision 13). Against: a fault in another part shows a few minutes later, on GitHub, where nothing merges while a check is red.
- **Give the check more time**. For: nothing else changes. Against: every session waits longer with each step.

## Questions waiting for their step

- Before real people come in: from which address and with which service emails are sent (decision 29). It should know keys, so that nothing is sent twice.
  And how long it is kept to whom and when an email went. What still waits from the trial goes before a real service is switched on (`docs/reference/emails.md`).
- Before real companies come in: at which address does somebody ask for an invitation? The page names none yet.
- Which country gets the first pack? Asked before the first pack is planned.
- Which signing service, and who pays for it: Madav or the company? Asked before it is planned.
- What is the app called for customers? Asked before it is shown in public.
- How do companies pay, and how much? Asked before real companies come in.
- In which region is the data stored? Asked together with the first company, step 47.
