# How it fits together

The overview of the product as it is today, and the list of its detailed pages. Open one page, the one the work needs.

## The parts and how they work together

A question goes one way through the parts, and the answer comes back:

1. `apps/web`, the page in the browser, asks the server under `/api/`.
2. `apps/server` hands the question and the records to the rules. It also serves the built page.
3. `packages/rules` decides what is answered. It describes what it needs from the records, and knows neither SQL nor the server.
4. `packages/records` alone asks PostgreSQL.

`packages/ui` holds the objects of the House theme, from which `apps/web` puts every screen together. It knows no wording and no records.

`packages/shared` holds the wording and the form of the answers. The page and the server both use it, so they always mean the same.

When the records cannot be reached, `packages/records` gives up after a few seconds, `packages/rules` answers "away" instead of failing,
`apps/server` sends that with the status 503 and the number of the fault, and `apps/web` says it in plain words with that number and asks again every three seconds.

An email is first put on a list in the records, together with the act that causes it. `apps/server` sends it from there, beside the answering.

Whoever is not signed in gets the sign-in page, and every door of the server asks who is there before it does anything.

A company comes in by an invitation from us, and sets itself up with three questions. Then it adds its places and teams, and says who belongs where.

Many companies share the app. PostgreSQL itself shows each line only to its company, which is named for one question at a time.

Two programs start the app. `apps/server/src/main.ts` is the real one, with its settings from the environment.
It knows the records by two roles: the app asks with one that owns nothing, and the changes run with the other.
At its start the app gives the records the shape it needs, by small numbered changes that run once each.
`apps/server/src/try.ts` is `npm start`: it brings a PostgreSQL of its own, builds the page, and starts the same server.

The owner tries the newest version at one link. That is the real program with one setting more, `TRIAL`: made-up companies and people, a lock in front, and a day that can be moved.

## The pages

| Subject | Page | Open it when |
|---|---|---|
| The screens: the frame, and how a step adds one | `docs/reference/screens.md` | A screen, a place of the menu, an address or a language is added |
| The records and how their shape changes | `docs/reference/records.md` | You add, change or remove a table or a column, or a change did not run |
| Companies, closed off from each other | `docs/reference/companies.md` | You add a table, a question to the records or an address of the server, or anything else that holds what belongs to a company |
| Signing in, and who is there | `docs/reference/signing-in.md` | You add a door of the server or a screen, need to know who asks, let somebody in or end that, or touch a code, a cookie or a sign-in |
| Setting up a company, its settings, and what comes next | `docs/reference/setting-up.md` | You add a setting of a company or a thing to the list on Home, need its country, currency or forms, ask for the first person, or touch an invitation |
| Places, teams, several legal companies, and who belongs where | `docs/reference/places-and-teams.md` | Something goes by place, team or legal company, points to one, or has to go somewhere when one closes, or you need the time zone of a place or a name from before |
| The log of who did what | `docs/reference/log.md` | Somebody can do something that has to be proved later: sign in, change a right, look at a hidden number, send out a file |
| Emails: how a step sends one, and what holds when sending breaks | `docs/reference/emails.md` | Something you build sends an email, a way of sending is added, or an email did not arrive |
| Faults: how one is told, written down and seen | `docs/reference/faults.md` | Something you build can fail, a fault's number has to be found, or something serious has to be raised |
| The trial version: its place at Render, updating, its lock, and which day it is | `docs/reference/online.md` | You touch how the app is built, started or updated, something holds on a certain day, or the trial version needs something more |
| The walks: every screen in a real browser | `docs/reference/walks.md` | A screen is added or changed, or a walk is red |
