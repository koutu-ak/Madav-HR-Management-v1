# Status

Rewritten at every step, never added to. What it no longer needs moves to `docs/history/`.
One file a build: a second build has its own, `docs/status-<build>.md`, with these same parts.
It is for agents. The owner reads his own page, which takes "In one line" and "Waiting for the owner" from here (the skill `status-report`).

- The report's link: https://claude.ai/artifact/UUHyf45U9TFioEq63tSSgc
- The mock-up, with its files in `docs/materials/mock-up/`: https://claude.ai/artifact/SNff5MFkTAGtKH83TxMgA3

## In one line

The building of stage 1, company and people, is being prepared. Step 56, the base of the app, starts as soon as you have answered the two questions about it. Nothing can be tried yet.

## Which build

Madav HR, the first version, stage 1: company and people. The owner, 31 December 2026: "I want build to start in new session as coordinator" (decision 24).

- 94 steps in six stages stand in `docs/plan/`. In stage 1, 33 are Ready. Steps 59 and 75 wait for one answer each.
- The stages 2 to 6 are agreed and for Next. Each is read back to the owner before it begins.
- Stability comes before everything else (decision 15).
- The agent opens and merges pull requests itself, once they are reviewed, tested and green (decision 11). Going live waits for the owner's yes.
- The tests run on GitHub, not all of them in the session (decision 13): push, and read the runs `parts` and `checks`.
- The owner is new to Claude and likes plain words, short tables, a picture where it helps, and questions with choices, a few at a time.

## Who coordinates

session_013KVeDjp88mLmyDa3tG8cfd, on the branch `claude/coordinator-stage-1`, since 31 December 2026. The first coordinator of this build.

## Merged

(nothing yet: each step by its number)

## Running

(nothing yet: the step by its number, its session, branch and pull request, a line each)

## The short list of the handover

(filled in at each handover, as the skill `handoff` says)

## Waiting for the owner

### 1. May it be made with these tools?

You said that this app belongs to madavai, which is made in TypeScript. Both ways below are TypeScript. The madavai repository cannot be opened from here.
Its House theme shows that its screens are made with React. What its server and records are made with is not known here.

- **React, Fastify, PostgreSQL 18 and Node.js 26, all in TypeScript** (recommended). For: the same language and the same kind of screens as madavai. Against: the screens and the server are two things to look after.
- **Look into madavai first**. For: the server and the records can match too. Against: step 56 waits until you give access to it.

### 2. What does "part of madavai" mean for this app?

On 30 December you chose "Fully separate, for good": its own sign-in and its own records (decision 7).

- **One of the family, still separate** (recommended). For: a fault in one app never stops the other, and pay and ID numbers stay in this app alone. Against: people sign in to each app.
- **Inside madavai, with one sign-in**. For: one sign-in for everything. Against: decision 7 falls, and the plan for signing in and for companies has to be made anew first.

### 3. The lock on main, which you switch on

You chose to switch it on. In the repository: Settings, then Branches, a rule for `main` that asks for a pull request and for the check named `checks`.

## Questions waiting for their step

- Before step 59: which hosting service exactly, with its price at that time.
- Before step 75: from which address and with which service emails are sent. The trial version needs neither.
- Which country gets the first pack? Asked before the first pack is planned.
- Which signing service, and who pays for it: Madav or the company? Asked before it is planned.
- What is the app called for customers? Asked before it is shown in public.
- How do companies pay, and how much? Asked before real companies come in.
- In which region is the data stored? Asked together with the first company, step 47.
