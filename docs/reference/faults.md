# Faults: how one is told, written down and seen

Every fault has a short number. The person at the screen sees a plain sentence with that number, and the same number stands in our notes.
What a fault says itself is written down nowhere: an error of PostgreSQL can carry a name that somebody typed, and so can an address.

## What stands in a note

These and nothing else: number, kind, place, count, the first time and the last time.

- **Kind**: one of the list `faultKinds` in `packages/shared/src/faults.ts`.
- **Place**: a door of the server by its pattern, such as `/api/people/:id`; a part of the server, from `serverPlaces`; or a screen, as `screen home`.
  A place the app does not have becomes "elsewhere".
- **Number**: six digits, worked out from kind and place. So the page and the server give the same one without asking each other. Very rarely two faults share one.
- Two faults with the same kind and place are one note with a higher count, whatever their texts say.

The table `fault` keeps them. Its columns are these alone, and its own rules refuse a text in the place of a kind or a number.

## How a step reports a fault

| Where it breaks | What to do |
|---|---|
| A door of the server throws | Nothing. It answers 500 with the number in the header `fault-number`, and the note is written |
| A rule answers "away" instead of throwing | Hand it `noted(faults, request, reply)` as its `report`, as `/api/greeting` does |
| Another part of the server | `faults.report(fault, 'server')`, or `faults.note(kind, place)` where the kind is known. It never fails, and nobody waits for it |
| A screen breaks while it is drawn | Nothing. `apps/web/src/guard.tsx` holds it |
| A press breaks, or anything else in the page | Nothing. It is told over the page, with its number |
| A screen asks the server | Ask with `askServer`, give the fault to `numberOf(fault, screen)`, and show `wording.fault.number(number)` in the `more` of `WentWrong` |

A new kind is a line in `faultKinds` and its words in `wording.watch.kind`. A new door or a new place of the menu is known by itself.
What a person did wrongly, such as an empty field, is no fault: the server answers with a status from 400 to 499, and nothing is written down.

**The server's log** takes one short sentence of ours a line (`apps/server/src/log.ts`). Never put a fault's `message` into it. For a change to the records there is `ChangeFault.plain`.

## Where the notes go

1. The server holds a note, and writes it into the records at once. What comes together is written together, so a thousand at once are a few questions.
2. While the records are away it holds up to 200 different notes and tries again every 3 seconds. With no room for more, new ones are let go, and the app works on.
3. The page sends its faults to `POST /api/faults`: kind, screen and count. Anybody can reach that door, so it takes 4 KB at most, 60 times a minute from all together,
   and refuses everything when one thing in it is not known.

A note is lost when the server ends while the records are away. When a connection breaks at the very moment a note is written, it can count twice.

## The page for us

`/watch` shows how the screens, the rules and the records are, the alarms, and the faults, the newest first. A part is "well" when nothing went wrong there for an hour.
While the older notes cannot be read, a part without a known fault is "not known", never "well".
The server answers it only to who is signed in, and only when the setting `WATCH_PAGE` is `on`. Missing means off. `npm start` switches it on.
While the records are away nobody can say who is signed in. Then it opens for whoever this server has seen in the last hour.
**The step about rights takes this over**: then the right to see it takes the place of the setting.

## For machines

- `GET /api/health`: 200 while the app runs.
- `GET /api/health/records`: 200 while the records are reached, otherwise 503.
- `GET /api/version`: which commit runs.

The first two say `well` or `away`, and nothing else. In the trial version the one about the records stands behind the lock: `docs/reference/online.md`. An app that is down cannot say so itself: whatever watches it from outside asks these.

## Alarms: the few serious things

`apps/server/src/alarms.ts` is the one place where one is raised: `alarms.raise(kind, place)`, and `alarms.end(kind, place)` when it is over.

| Kind | Raised by |
|---|---|
| `app-down` | the server itself, when the records are away for longer than 30 seconds: then nobody can work |
| `backup-failed` | the step about backups |
| `information-at-risk` | the daily look at the marks of the log (`docs/reference/log.md`), and every step that finds such a thing |

- It is raised once a case, by all copies of the app together and across a new start: the table `alarm` remembers it. The next case begins after `end`.
- What the records say decides: when one copy ends a case, the others show it no more. While the records are away each copy goes by its own memory, and writes it down later.
- **The door for sending**: `startServer(settings, { tellAlarm })` hears each case once. When it fails, at once or later, the log says so and the app goes on.
  Without it an alarm becomes an email to the address in the setting `ALARM_EMAIL`. What holds while the records are away: `docs/reference/emails.md`.
