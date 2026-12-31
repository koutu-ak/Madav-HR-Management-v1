# Status

Rewritten at every step, never added to. What it no longer needs moves to `docs/history/`.
One file a build: a second build has its own, `docs/status-<build>.md`, with these same parts.
It is for agents. The owner reads his own page, which takes "In one line" and "Waiting for the owner" from here (the skill `status-report`).

- The report's link: https://claude.ai/artifact/UUHyf45U9TFioEq63tSSgc
- The mock-up, with its files in `docs/materials/mock-up/`: https://claude.ai/artifact/SNff5MFkTAGtKH83TxMgA3

## In one line

The building of stage 1, company and people, is being prepared. Step 56, the base of the app, starts as soon as you say yes to the two questions about it. Nothing can be tried yet.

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

### 1. May the app be laid out in these six parts?

Each part has one job and is tested by itself. Step 56 cannot start before your yes.

| Part | In plain words |
|---|---|
| `apps/web` | The screens, what people see |
| `apps/server` | The one program that runs, and puts the other parts together |
| `packages/rules` | Who may do what, and what is missing |
| `packages/records` | The only part that touches the stored information |
| `packages/shared` | What all of them use: the wording, and the form of what they send each other |
| `packages/ui` | The buttons, fields and tables of the Madav House theme. It comes with step 1 |

- **Yes, these six parts** (recommended). For: a fault stays in one part, and only one part can reach the information. Against: more folders at the start.
- **Fewer parts, three**: screens, server, shared. For: quicker at the start. Against: rules and records mix, and pulling them apart later is risky.

### 2. May it be made with these tools?

All are free, widely used and looked after for years.

- **React, Fastify, PostgreSQL 18 and Node.js 26** (recommended). For: PostgreSQL itself can close each company off, and this Node.js is looked after until April 2029. Against: the screens and the server are two things to look after.
- **One ready-made kit for screens and server, Next.js**. For: less to put together at first. Against: big changes come with its new versions, and rules and screens mix more easily.

### 3. Shall GitHub refuse a merge while a check is red?

Only you can switch it on: the repository's Settings, then Branches, a rule for `main` that asks for a pull request and for the check named `checks`.

- **Switch it on** (recommended). For: a second lock, which holds even if an agent makes a mistake. Against: two minutes of your time.
- **Leave it off**. For: nothing to do. Against: only the agents' own rules guard `main`.

### 4. What is your first name?

The rules ask every session to begin its messages with it. It is written into the settings of the project once, which is public.

- **Tell it in the chat** (recommended). For: a missing name then shows you that a session has lost its rules. Against: it stands in a public file.
- **Use another word**. For: nothing personal in public, any word you like will do. Against: none.

## Questions waiting for their step

- Before step 59: which hosting service exactly, with its price at that time.
- Before step 75: from which address and with which service emails are sent. The trial version needs neither.
- Which country gets the first pack? Asked before the first pack is planned.
- Which signing service, and who pays for it: Madav or the company? Asked before it is planned.
- What is the app called for customers? Asked before it is shown in public.
- How do companies pay, and how much? Asked before real companies come in.
- In which region is the data stored? Asked together with the first company, step 47.
