# The screens: the frame, and how a step adds one

Every screen stands in the same frame: the menu, the top bar with the switch of the face, and the page. No screen draws any of it.
The objects are in `packages/ui`, the frame's behaviour and the screens in `apps/web`, the words in `packages/shared`.

## A place of the menu gets its screen

1. Write the screen as a component in a file of its own in `apps/web/src/`. It gives back one `Page` from `packages/ui`, with its title and one line.
2. Name it in `apps/web/src/places.ts`, as `screen` of its place. Nothing else of the frame is touched. Until then the place says that it is built later.
3. Its words go into `packages/shared/src/words/en.ts`.
4. It gets its walk: `docs/reference/walks.md`.

A new place is a line in `places.ts`, its name in `wording.places`, and its icon in `packages/ui/src/icons.tsx`.

## The three quiet forms

| While | Use | Example |
|---|---|---|
| the answer is on its way | `<Loading>` | Home, before the greeting is there |
| there is nothing to show | `<Empty name="…">` | a place that is built later |
| it did not work | `<WentWrong>`, with `trying` when the page tries again by itself, or an `action`. The number of the fault goes into `more` | Home, while the records are away |

A screen that throws an error needs nothing of its own: `apps/web/src/guard.tsx` shows "Something went wrong" with a number in its place, and the menu works on.
How a screen gets the number of a fault: `docs/reference/faults.md`.

## Fields

`Field` (to type, a few words, a day, an email address, or a code) and `Choice` (one of a few) stand under their name, beside each other in `Controls`. The log, `apps/web/src/log.tsx`, is the example, also for a list that gets longer as one goes down.
Where there can be many, `LongList` shows a list one can search, a part at a time, and `PartChoice` a choice one can search first: `apps/web/src/part-view.tsx`.
What is sent together stands in a `Form`, with a `Button` that says `submit`: then Enter sends it too.
**The main button**, `kind="primary"`, is for the one thing a screen is there for, one on a screen at most. Its white words on the accent are fainter than words may be elsewhere: the owner keeps them as the theme has them, for this button alone. `apps/web/src/sign-in.tsx` is the example.

## Addresses

- `apps/web/src/address.ts` is the whole of it, a few lines of our own. A link is `{...linkTo('/people')}` on a `Button` or a `Li`; code opens a place with `open('/people')`.
- An address is found when it is one of `places.ts`, letter by letter. Every other one shows "This page does not exist".
- An address with a key in it, such as `/companies/<key>`, is looked up in `app.tsx`, and its screen asks the server. What the server does not give shows the same "This page does not exist".
  `apps/web/src/company.tsx` is the example. It is in no menu: a company's page is reached by its address alone.
- The server hands out the page for every address a browser opens, with the status 200. Under `/api/` and `/assets/` an unknown one stays an error.
- `/settings`, for the first person of a company, is reached from Home. `/set-up` is open to everybody, and what it shows hangs on the invitation: `docs/reference/setting-up.md`.
- `/places`, `/teams`, `/legal-companies` and `/who-is-where`, for the first person too, are reached from Home and from the settings. Behind each stands the key of one of it: `partAt` in `places.ts`.
- `/watch`, `/log` and `/trial-emails` are in no menu either, and each has a setting that opens it: `beside` in `places.ts`. They name the browser's tab themselves, once the server has said that they are there.
- When another page opens, the focus goes to its `<main>`, so that it is read aloud and the Tab key goes on from there.

- Whoever is not signed in gets the sign-in page at every address but `/trial-emails` and `/trial`, without the menu. No screen looks for that: `docs/reference/signing-in.md`.
- A screen asks the server with `askServer` alone: it says which company the page shows, and for whom it was made. `docs/reference/signing-in.md`
- When somebody goes over to another company, or somebody else signs in, in a second window, every screen begins anew. **A form in which much is typed keeps what was typed**, beside the company and the person it was typed for, and offers it again there. The first step with such a form builds that.
- `/account` says who is signed in, in which company, and has the ways out. The press with the name at the top leads there.
- `/trial` is there in the trial version alone, and the quiet line over every page too. The line is the `note` of `Frame`: `docs/reference/online.md`.

`react-router` is not used. The app needs links, back and forward, which the browser does itself, and one look-up in a list.
That is as safe in a few lines that the walks hold, without a package whose main versions change. If steps come to need much more, it is weighed again.

## Light and dark

`data-theme` on the page's root is the chosen face; without it the computer's own setting holds. `apps/web/src/house-theme.ts` makes both from the theme's
`tokens.json`. A few lines in the page's head put the kept choice there before anything is drawn. A screen never asks which face it is on.

## Phone and computer

- In a window up to 900 points wide the menu is folded away behind its press. The width is the mock-up's; the theme names none.
- There, and wherever a finger is used, the theme's phone values hold: `packages/ui/src/base.css`. A screen needs no rule of its own for this.
- Start and end, never left and right. Set `dir="rtl"` on the page's root to see a screen mirrored.

## A language

A file beside `packages/shared/src/words/en.ts`, and a line in `wording.ts` with the way it is written. `npm run types` names every word that is missing.
