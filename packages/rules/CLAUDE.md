# rules

What this part does: it decides what is answered, who may do what, and what is missing.

- Other parts use it only through `src/index.ts`, its front door.
- The records are handed in. This part knows no SQL, no server and no screen.
- What belongs to a company comes from records that hold that one company alone. Without them, nothing is there.
- What it needs from the records it describes itself, as an interface.
- An act whose line in the log could not be written was not done. The answer says so, and the person tries again: `src/log.ts`.
- Who hears of something by email is decided here, such as the owner of a company whose log gets shorter: `src/log.ts`.
- What is said after asking for a code and after trying one is decided in `src/sign-in.ts`. It never tells whether an address is known.
- `src/countries.ts` knows what is usual in each country, from Node.js and from `cldr-core` (Unicode's free licence, beside it in `node_modules`). No country is named in our program.
- `src/set-up.ts` decides which question comes next, when a company is made, and which setting can be chosen: `docs/reference/setting-up.md`.
- `src/parts.ts` answers about places, teams and legal companies, and works out what follows from the country of a new one: `docs/reference/places-and-teams.md`.
- A fault is reported and answered in the agreed form, never thrown at the one who asks. `src/watch.ts` decides what the page for us says.
- Its checks: `node --test "packages/rules/test/*.test.ts"`
