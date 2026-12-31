# web

What this part does: the screens, what people see. React, built with Vite.

- Others use it only through `src/index.ts`, its front door, which builds the page. In the browser it begins in `src/main.tsx`.
- It speaks to the server alone, under `/api/`, in the form that `packages/shared` holds.
- A screen names a value of the House theme, such as `var(--canvas)`. `src/house-theme.ts` makes them from `design/house-theme/tokens.json`.
- The words come from `packages/shared`. None stands in a screen.
- What cannot be reached is said in plain words and tried again. The page never stays white.
- Tests load a `.tsx` file through Vite, because Node.js cannot read one by itself.
- Its checks: `node --test "apps/web/test/*.test.ts"`
- Each new screen gets its walk in `test/walks/<subject>.walk.ts`, in a real browser: `docs/reference/walks.md`. To run them: `npm run walks`
