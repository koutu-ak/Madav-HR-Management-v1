# shared

What this part does: it holds the wording, and the form of what the server and the page send each other.

- Other parts use it only through `src/index.ts`, its front door.
- Every word a person reads in the app stands in `src/words/en.ts`, and nowhere else. Others take it as `wording`.
- A language is a file beside it and one line in `src/wording.ts`. That file alone chooses which one is spoken.
- `src/faults.ts` holds what may stand in a note about a fault: a short list of kinds, places and fields. What is not on it stays out.
- `src/log.ts` holds the kinds of act for the log of who did what, and which fields each may carry. A value never stands in one: `docs/reference/log.md`.
- `src/sign-in.ts` holds the limits of signing in, and the one form of an address: `docs/reference/signing-in.md`.
- `src/set-up.ts` holds the questions, the settings and the things that come next, and `src/forms.ts` writes a day and a number as a company does: `docs/reference/setting-up.md`.
- `src/parts.ts` holds what is sent about places, teams and legal companies, and by what two names are the same: `docs/reference/places-and-teams.md`.
- `src/emails.ts` holds the kinds of email and what each one says: `docs/reference/emails.md`.
- It runs in the browser and on the server: nothing here needs Node.js, a screen or the network.
- Its checks: `node --test "packages/shared/test/*.test.ts"`
