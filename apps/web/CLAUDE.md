# web

What this part does: the screens, what people see. React, built with Vite.

- Others use it only through `src/index.ts`, its front door, which builds the page. In the browser it begins in `src/main.tsx`.
- It speaks to the server alone, under `/api/`, in the form that `packages/shared` holds, and through `askServer` in `src/ask.ts` alone: that one says which company the page shows, and for whom it was made.
- A screen is put together from the objects of `packages/ui`, and has no style of its own.
- `src/house-theme.ts` makes the theme's values usable, such as `var(--canvas)`, from `design/house-theme/tokens.json`.
- The places of the menu, their addresses and their screens stand in `src/places.ts`. How a screen is added: `docs/reference/screens.md`
- The words come from `packages/shared`. None stands in a screen.
- What cannot be reached is said in plain words and tried again. A screen that breaks is held by `src/guard.tsx`. The page never stays white.
- A fault goes through `src/faults.ts` and shows its number. Its kind and screen alone leave the browser: `docs/reference/faults.md`.
- Whoever is not signed in gets `src/sign-in.tsx` in the place of every screen. `src/who.ts` knows who is signed in, and asks again. No screen asks for it: `docs/reference/signing-in.md`.
- The page of a company is `src/company.tsx`, at `/companies/<key>`. What the server does not give does not exist, and the page says nothing more.
- Setting up a company is `src/set-up.tsx`, with `src/country.tsx` for finding a country. The settings are `src/settings.tsx`, and the list on Home is `src/next.tsx`: `docs/reference/setting-up.md`.
- The places, teams, legal companies and who is where are `src/parts.tsx`, with what they share in `src/part-view.tsx`: `docs/reference/places-and-teams.md`.
- A press that changes something goes through `press` in `src/press.ts`. When its answer is lost, the page asks what holds, and never says that nothing was done before it knows: `docs/reference/log.md`.
- The page for us is `src/watch.tsx`, at `/watch` and in no menu. The server answers it only while its setting is on.
- The log of who did what is `src/log.tsx`, at `/log` and in no menu. **The step about rights puts it there.**
- The page for trial emails is `src/trial-emails.tsx`, at `/trial-emails` and in no menu. The server answers it only where emails are trial emails.
- `src/trial.tsx` is the quiet line and the page `/trial` of the trial version. Without the server's mark in the page neither is there: `docs/reference/online.md`.
- `buildPage` always makes the real page, whatever `NODE_ENV` says.
- Tests load a `.tsx` file through Vite, because Node.js cannot read one by itself.
- A test file that starts Vite gives it a `cacheDir` of its own, and takes it away at the end. In the usual one, two that run at the same time get in each other's way.
- Its checks: `node --test "apps/web/test/*.test.ts"`
- Each new screen gets its walk in `test/walks/<subject>.walk.ts`, in a real browser: `docs/reference/walks.md`. To run them: `npm run walks`
