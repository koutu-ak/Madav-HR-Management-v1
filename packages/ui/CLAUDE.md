# ui

What this part does: the objects of the Madav House theme, from which every screen is put together.

- Others use it only through `src/index.ts`, its front door. It runs in the browser.
- An object bears the name the theme gives it. The theme: `design/house-theme/README.md`.
- An object is added when a step needs it, never ahead. What the theme does not have is asked, never drawn up.
- It knows no wording, no address and no record: whoever uses an object hands these in.
- A style names a value of the theme, such as `var(--panel)`. No colour, size or font is written by hand.
- Start and end, never left and right, so that a language written from right to left mirrors the screen.
- What differs on a phone is a second value of a token, in `src/base.css`. An object does not ask where it is.
- The main button, `kind="primary"`, stands once on a screen at most.
- What is typed or chosen is a `Field` or a `Choice`, beside each other in `Controls`, or in a `Form` where it is sent together.
- Another document, such as an email, stands in a `Preview`: nothing of the page reaches into it, and no program in it runs.
- Icons are lucide's, each imported by itself in `src/icons.tsx`. Their licence stands beside it.
- Logos come from `design/house-theme/logos/` as they are.
- A test file that starts Vite gives it a `cacheDir` of its own, and takes it away at the end. In the usual one, two that run at the same time get in each other's way.
- Its checks: `node --test "packages/ui/test/*.test.ts"`
