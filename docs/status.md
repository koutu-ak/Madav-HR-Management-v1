# Status

Rewritten at every step, never added to. What it no longer needs moves to `docs/history/`.
One file a build: a second build has its own, `docs/status-<build>.md`, with these same parts.
It is for agents. The owner reads his own page, which takes "In one line" and "Waiting for the owner" from here (the skill `status-report`).

- The report's link: https://claude.ai/artifact/UUHyf45U9TFioEq63tSSgc
- The mock-up, with its files in `docs/materials/mock-up/`: https://claude.ai/artifact/SNff5MFkTAGtKH83TxMgA3

## In one line

The place where you try the app, step 59, is ready for your clicks at Render. Step 75, sending emails, is being mended after its first review. Then comes signing in.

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

Found on the way: `npm audit` names two moderate warnings in `@fastify/static` 11.0.0, with no newer version yet.
For the brief of step 75: its sender goes in as `tellAlarm`. While the records are away, each copy of the app tells the same alarm.
For the brief of step 76: the app's role cannot list the companies, so old lines of the log go, and its marks are checked, only for companies somebody has used since the start.
For the brief of step 61: only a mark of the log that is kept elsewhere shows a chain that a superuser worked out anew.

## Running

- Step 75, Sending emails safely: branch `claude/step-75-sending-emails-safely`, brief `docs/briefs/075-sending-emails-safely.md`, session_013KVeDjVDLa3kJPVHhjCbYu, started 2 January 2027, 01:14 UTC.
  Pull request #28: in the review of commit c6e9c23 no email was lost. Its seven gaps are closed, and 6660ff6 passed but for one sentence in `docs/reference/emails.md`. Then it merges; its change is 0006.
- Step 59, A place where you try the app: merged with pull request #29. It is Done once it runs at Render and the last lines are tried there. No worker holds it: a fault there gets a new worker and the branch `claude/step-59-a-place-where-you-try-the-app-2`.
  To look at with the first start: that the address of the records goes through no pooler, that its role may make roles, and that `arrival` finds the link (it reads it in `CLAUDE.md`).

## What comes next

Step 2, signing in, once step 75 is merged; its brief is written. Step 61, backups, once step 59 is merged. Then step 5, setting up a company.
The link goes into `CLAUDE.md` once the owner has sent it. "Build" there becomes `node apps/server/src/build.ts`. Both need an edit of a locked file, which waits for a press of the owner: do it alone, never with other work behind it.

Before every merge of a branch that changes the records: `main` is merged into it first and the runs are green after that. Two branches can carry the same change number and both be green.
Render takes a commit of `main` only when every check on it is green. So a branch is pushed only with a commit of its own on it, never as a bare copy of `main`: its next push would break off the checks that stand on that commit.

## The short list of the handover

(filled in at each handover, as the skill `handoff` says)

## Waiting for the owner

### 1. Make the place at Render where you try the app

It takes about 15 minutes, costs 13.30 US dollars a month before tax, and only you can do it. Every press stands on the page "Trying the app at Render", in the list of pages to read.

- **Do it now** (recommended). For: you see every step for real, and we learn early whether all works at Render. Against: the monthly cost begins today, and so far there is little to see.
- **Do it after signing in is built**. For: there is more to try, and you pay later. Against: a fault at Render shows later, and the backups wait.

### 2. The lock on main, which you switch on

You chose to switch it on. In the repository: Settings, then Branches, a rule for `main` that asks for a pull request and for the three checks named `checks`, `walks` and `records`.

## Questions waiting for their step

- Before the first step with a main button: the theme's white on its blue is 2.5 to 1, below the usual 4.5 to 1. Keep the theme's button (advised), or ask the theme's owner for a darker blue?
- Before real people come in: from which address and with which service emails are sent (decision 29). It should know keys, so that nothing is sent twice.
  And how long it is kept to whom and when an email went. What still waits from the trial goes before a real service is switched on (`docs/reference/emails.md`).
- Which country gets the first pack? Asked before the first pack is planned.
- Which signing service, and who pays for it: Madav or the company? Asked before it is planned.
- What is the app called for customers? Asked before it is shown in public.
- How do companies pay, and how much? Asked before real companies come in.
- In which region is the data stored? Asked together with the first company, step 47.
