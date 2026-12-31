Step 1: The frame of the app

Build: Madav HR, stage 1, company and people. Its status file: `docs/status.md`.

## 1. Why

Step 1 of the plan, `docs/plan/001-the-frame-of-the-app.md`. Every later screen stands in this frame, so what is right here is right everywhere.
Read that step, "What is always true" in `docs/blueprint.md`, `design/house-theme/README.md` whole, `.claude/rules/house-theme.md` and `docs/reference/walks.md`. No other step.

## 2. What the owner will see

- On a computer the menu stands at the left, as in the mock-up; on a phone it opens and closes with a press.
- A sun or moon at the top right changes between light and dark, and the choice is still there after the browser was closed.
- Home shows the greeting from the records. The other places of the menu open too, and say in the quiet empty form that they are built later.

## 3. What to build

- `packages/ui`, a new part, agreed as decision 25, in the project's shape: the objects of the House theme that this step needs, and no more. Among them the frame, the menu, the top bar, the switch of the face, a page with its title and line, and the three quiet forms: loading, empty, something went wrong.
  They are written new in TypeScript and React from the theme's README and its `tokens.json`, and bear the names the README gives them. No tool or library of ready-made objects from outside.
  What makes the theme's values usable in a page (`apps/web/src/house-theme.ts`) moves into it, if that is cleaner. There is one way, not two.
- `apps/web`: the frame around every screen, and the addresses. Each place of the menu has an address of its own, and back, forward and reload work. `react-router` may be used: read its current documentation. If a few lines of our own do it as safely, take those, and say why.
- The places of the menu, as HR sees them in the mock-up (`docs/materials/mock-up/app.js`, the list `NAV`), stand in one list, without "How it all fits", which only explains the mock-up. A later step gives a place its screen without touching the frame.
- The choice of the face: until somebody has chosen, the computer's or phone's own setting holds. The page never flashes in the wrong face at the start. Where the browser refuses to keep the choice, the switch still works.
- All wording stands in `packages/shared`, in one place, in a form that lets a language be added. Nothing in the layout relies on left and right where start and end will do, because languages written from right to left come later.
- An address that does not exist: a friendly page with the way back. For a reload on any address, `apps/server/src/server.ts` has to hand out the page. An unknown address under `/api/` stays an error.
- A screen that breaks shows the form "something went wrong", and the menu still works.
- Icons: lucide's line icons, as the theme says, under their free licence, each imported by itself. Name the licence in the pull request.
- Logos only from `design/house-theme/logos/`, as they are.
- True afterwards: the parts' own `CLAUDE.md`, a page `docs/reference/screens.md` on how a later step adds a screen, with its line in `docs/reference/README.md`, and `README.md`.

## 4. What not to do, and who else is in these files

- No signing in, no rights, no company's logo, no search. No switch between HR and employee, as the mock-up has.
- Nothing is copied from the mock-up. It shows the look and the words; the step holds where they differ.
- `design/house-theme/` is never edited. No colour, size or font is written by hand. What the theme does not have is asked, never drawn up.
- Step 57 may still run. It has `packages/records/`, the start of `apps/server/` and `.github/workflows/records.yml`. In `apps/server/src/server.ts` touch only how the page is handed out.
- `CLAUDE.md` and `AGENTS.md` at the top, `docs/status.md`, `docs/plan/`, `docs/decisions.md` and the report are not yours.

## 5. The checks

- `npm run types`, `node tools/check-shape.mjs`, `node --test "<part>/test/*.test.ts"` for each part you touched, and all walks.
- A walk for each line of "Good looks like" and "Ifs and buts", in all four forms, the font that does not load and the very long name among them. The keyboard walk goes through the whole menu, and the focus can be seen at every place.
- The older walk of the greeting keeps its promises. Where it no longer fits, leave it red and name it, as the skill `check-step` says.
- Two guards the walks still lack, found in the review of step 58, are added to what every screen must hold (`apps/web/test/walks/every-screen.ts`), each with its fault in `every-screen.walk.ts`:
  words that cannot be read against their background, and a walk that is skipped on GitHub, which now counts as green.
  Where the theme's own accent is below the usual contrast (its README names the figures), the theme holds: large words and marks may use it, small reading text never.
- Look at each form yourself, in light, dark and at phone width, and set it beside the mock-up.
- Then push. Every run on GitHub has to be green on your last commit.

## 6. The report

To the coordinator, session_013KVeDjp88mLmyDa3tG8cfd, with `send_message`, ten lines at most: how to try it, the checks with their counts, what was red and what you did about it, and what is broken, unfinished or not checked.
The details go into the pull request, titled "Step 1: The frame of the app". Open it as a draft, and mark it ready when the checks pass.

## 7. The model

`claude-opus-5-6` at `high`. More than the least, because every later screen takes its shape from this one.
