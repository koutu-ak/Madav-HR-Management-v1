# Status

Rewritten at every step, never added to. What it no longer needs moves to `docs/history/`.
One file a build: a second build has its own, `docs/status-<build>.md`, with these same parts.
It is for agents. The owner reads his own page, which takes "In one line" and "Waiting for the owner" from here (the skill `status-report`).

- The report's link: https://claude.ai/artifact/UUHyf45U9TFioEq63tSSgc
- The mock-up's link: https://claude.ai/artifact/SNff5MFkTAGtKH83TxMgA3

## In one line

The blueprint is filled in, and the plan has 48 numbered steps in six stages. Next we talk through the details of stage 1. Nothing is built, and nothing will be until you say "start building".

## Which build

Madav HR, the first version. The requirements are agreed (`docs/pages/requirements.md`). The six stages are agreed, and each step stands in `docs/plan/` by its title. Now the details of stage 1 are asked, one step after the other (the skill `make-blueprint`).
The owner, 30 December 2026: "Don't build now yet".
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

### 1. Is the blueprint right?

Chapters 1 to 3 say what the app is, when the first version is finished, and what is always true. Chapter 5 shows every step.

- **Yes, go on to the details of stage 1** (recommended). For: they are asked with questions and answers, and still only on paper. Against: nothing, as all of it can still be changed.
- **Change something first**. For: it is quicker to change now than later. Against: the details wait.

## Questions waiting for their step

- Which country gets the first pack? Asked before the first pack is planned.
- Which signing service, and who pays for it: Madav or the company? Asked before it is planned.
- What is the app called for customers? Asked before it is shown in public.
- How do companies pay, and how much? Asked before real companies come in.
- In which regions is the data stored? Asked before real people use the app.
