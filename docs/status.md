# Status

Rewritten at every step, never added to. What it no longer needs moves to `docs/history/`.
One file a build: a second build has its own, `docs/status-<build>.md`, with these same parts.
It is for agents. The owner reads his own page, which takes "In one line" and "Waiting for the owner" from here (the skill `status-report`).

- The report's link: https://claude.ai/artifact/UUHyf45U9TFioEq63tSSgc
- The mock-up, with its files in `docs/materials/mock-up/`: https://claude.ai/artifact/SNff5MFkTAGtKH83TxMgA3

## In one line

Eight steps are done. Step 2, signing in, is being built. After it you make the place at Render where you try the app, as you decided.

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

Found on the way: `npm audit` names two moderate warnings in `@fastify/static` 11.0.0, with no newer version yet.
For the brief of step 76: the app's role cannot list the companies, so old lines of the log go, and its marks are checked, only for companies somebody has used since the start.
For the brief of step 61: only a mark of the log that is kept elsewhere shows a chain that a superuser worked out anew.

For the brief of step 76: sign-ins that have run out stay in the records until that account signs in again.
For the briefs of steps 5 and 6: letting somebody in and ending an entry write no line in the log yet, and the log opens for the first person of a made-up company alone.

For the brief of step 14: a door that takes large files needs its own limit of time, and a long form keeps what was typed when the company changes.

## Running

- Step 2, Signing in with a code by email: branch `claude/step-2-signing-in-with-a-code-by-email`, brief `docs/briefs/002-signing-in-with-a-code-by-email.md`, session_013KVeDjzTVXc6s4VYehkTy8, started 2 January 2027, 02:54 UTC.
  Agreed with it: a second table of keys alone beside `email_turn`, `account_company`. Older walks that open a screen without signing in turn red and wait for the reviewer.
  Pull request #32: in the review of commit 8ab5df5 nobody got in from outside. The second review passed but for one rest, mended in a0e6ec3. One last change is with the worker, then the reviewer looks at it and the step merges as it was agreed.
  The eighth gap waits for the owner's answer below. Is it "longer waits and a link", it gets a new worker and the branch `claude/step-2-signing-in-with-a-code-by-email-2`.
  The eight older checks that were red are behind, as the reviewer decided, and the worker changes them so.
- Step 59, A place where you try the app: merged with pull request #29. It is Done once it runs at Render, which the owner does after step 2 is merged, and the last lines are tried there.
  No worker holds it: a fault there gets a new worker and the branch `claude/step-59-a-place-where-you-try-the-app-2`.
  To look at with the first start: that the address of the records goes through no pooler, that its role may make roles, and that `arrival` finds the link (it reads it in `CLAUDE.md`).

## What comes next

Once step 2 is merged: ask the owner for the clicks at Render (decision 31; the page is `docs/pages/trying-the-app.md`), and start step 5, setting up a company, beside it. Then step 62, the password. Step 61, backups, once step 59 runs at Render.
The link goes into `CLAUDE.md` once the owner has sent it. "Build" there becomes `node apps/server/src/build.ts`. Both need an edit of a locked file, which waits for a press of the owner: do it alone, never with other work behind it.

Before every merge of a branch that changes the records: `main` is merged into it first and the runs are green after that. Two branches can carry the same change number and both be green.
Render takes a commit of `main` only when every check on it is green. So a branch is pushed only with a commit of its own on it, never as a bare copy of `main`: its next push would break off the checks that stand on that commit.

## The short list of the handover

(filled in at each handover, as the skill `handoff` says)

## Waiting for the owner

### 1. The lock on main, which you switch on

You chose to switch it on. In the repository: Settings, then Branches, a rule for `main` that asks for a pull request and for the three checks named `checks`, `walks` and `records`.

### 2. Signing in: what holds off a stranger, and lets the right person in

Agreed is: five wrong codes, then the sign-in waits for 15 minutes. That leaves two weak spots. A stranger who tries day and night for a whole year has a chance of about 1 in 6 to guess a code of one person.
And a stranger can block somebody who signs in on a new phone or computer, for as long as the stranger goes on.

- **Longer waits, and a link in the email** (recommended). Each further wait for the same address is longer, up to a day, and the email also carries a link that opens the app on the device where it is pressed.
  For: guessing becomes nearly hopeless, and the right person always gets in. Against: one more thing in the email, and a little more to build.
- **Keep it as agreed**. For: simpler. Against: both weak spots stay until the second proof, step 3, which protects HR, the owner and payroll alone.

## Questions waiting for their step

- Before real people come in: from which address and with which service emails are sent (decision 29). It should know keys, so that nothing is sent twice.
  And how long it is kept to whom and when an email went. What still waits from the trial goes before a real service is switched on (`docs/reference/emails.md`).
- Which country gets the first pack? Asked before the first pack is planned.
- Which signing service, and who pays for it: Madav or the company? Asked before it is planned.
- What is the app called for customers? Asked before it is shown in public.
- How do companies pay, and how much? Asked before real companies come in.
- In which region is the data stored? Asked together with the first company, step 47.
