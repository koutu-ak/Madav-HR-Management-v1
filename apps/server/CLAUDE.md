# server

What this part does: the one program that runs. It puts the other parts together, answers under `/api/`, and serves the built page.

- It holds no rule of the product and no SQL. It hands the records to the rules.
- `src/main.ts` is the app as it runs for real. `src/try.ts` is `npm start`, for trying alone.
- Settings come from the environment: `DATABASE_URL`, `HOST`, `PORT`, `PAGE_FOLDER`. One that is missing stops the start, by its name. None is filled in, and no value is ever shown.
- `WATCH_PAGE` is the one setting that may be missing: `on` hands out the page for us at `/watch`, and missing means off, because nobody signs in yet. **The step about rights takes this over.**
- A fault goes to `src/faults.ts` and gets a number. Its text goes nowhere, neither into an answer nor into the log: `docs/reference/faults.md`.
- `src/log.ts` takes short sentences of ours alone. `src/answering.ts` sets Fastify up so that nothing gets past this.
- Something serious is raised in `src/alarms.ts`, and nowhere else.
- A browser that opens any address gets the page, which knows its places. What is unknown under `/api/` stays an error.
- It starts and stays up while the records are away. `src/shaping.ts` runs the changes to the records beside the answering, once they are there.
- `src/changes.ts` prints the list of those changes: `node apps/server/src/changes.ts`, with `DATABASE_URL`.
- It closes cleanly when it is stopped: what was asked is answered first.
- A new setting goes into `src/settings.ts` and into this list.
- Its checks: `node --test "apps/server/test/*.test.ts"`
