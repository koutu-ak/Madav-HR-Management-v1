# Status

Rewritten at every step, never added to. What it no longer needs moves to `docs/history/`.
One file a build: a second build has its own, `docs/status-<build>.md`, with these same parts.
It is for agents. The owner reads his own page, which takes "In one line" and "Waiting for the owner" from here (the skill `status-report`).

- The report's link: https://claude.ai/artifact/UUHyf45U9TFioEq63tSSgc
- The mock-up's link: https://claude.ai/artifact/SNff5MFkTAGtKH83TxMgA3

## In one line

The plan is complete on paper: 94 steps in six stages, agreed with their details. Four of them keep a question that is asked just before they begin. Nothing is built, and nothing will be until you say "start building".

## Which build

Madav HR, the first version. The requirements are agreed (`docs/pages/requirements.md`). The six stages are agreed, and each step stands in `docs/plan/` by its title.
On his word every step of the first version has its details already, not stage 1 alone. The details he did not name are the agent's advice: they are read back stage by stage, and agreed before anything is Ready.
The owner, 30 December 2026: "Don't build now yet". On the last stage: "Agreed, plan complete". He has not said "start building".
The tests run on GitHub, not all of them in the session (decision 13): push, and read the runs `parts` and `checks`. The agent opens and merges the pull requests itself once they are green (decision 11).

## Who coordinates

Nobody. A direct session talks to the owner.

## Merged

(nothing yet: each step by its number)

## Running

(nothing yet: the step by its number, its session, branch and pull request, a line each)

## The short list of the handover

(filled in at each handover, as the skill `handoff` says)

## Waiting for the owner

### 1. When shall the building begin?

Everything that can be settled on paper is settled. Building begins with stage 1, and its first step is step 56, the base of the app.

- **In a new session, with one that coordinates** (recommended). For: a fresh start reads the plan from the repository, and hands each step to a worker of its own. Against: you open one new session.
- **Wait**. For: time to read the plan again, or to show the mock-up to somebody. Against: nothing gets lost by waiting.

### 2. Shall GitHub refuse a merge while a check is red?

Only you can switch it on: the repository's Settings, then Branches, a rule for `main` that asks for a pull request and for the check named `checks`.

- **Switch it on** (recommended). For: a second lock, which holds even if an agent makes a mistake. Against: two minutes of your time.
- **Leave it off**. For: nothing to do. Against: only the agents' own rules guard `main`.

## Questions waiting for their step

- Which country gets the first pack? Asked before the first pack is planned.
- Which signing service, and who pays for it: Madav or the company? Asked before it is planned.
- What is the app called for customers? Asked before it is shown in public.
- How do companies pay, and how much? Asked before real companies come in.
- In which region is the data stored? Asked together with the first company, step 47.
