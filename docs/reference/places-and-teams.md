# Places, teams, legal companies, and who belongs where

A company has places, teams and one legal company or several. In the program each of them is a **part** of the company: `place`, `team` or `legal-company`.
Each person belongs to one legal company, and to a place and a team where somebody has said so. It holds what is so today. The days and the history come with step 9.

The pages: `/places`, `/teams`, `/legal-companies`, `/who-is-where`, each with a page for one of them behind it. They are in no menu. One comes to them from the list on Home and from the settings.
Until there are rights, the first person of a company alone sees and changes any of it. **The step about rights puts its rights in the place of `ownOfFirst` in `apps/server/src/part-doors.ts`, and of `asFirst` in `packages/records/src/parts.ts`.**

## What a later step asks

All of it through `records.of(company)`:

| Wanted | How |
|---|---|
| All places, teams and legal companies, open and closed, with how many people each has | `readParts()` |
| Everybody who can sign in, and where they belong | `readBelonging()` |
| The time zone of a place, also of a closed one | `zoneOf(place)` |
| What something was called at a moment | `nameAt(part, key, when)`. For a day, hand in its end in the time zone that counts there |

Inside a question of its own, a step joins the table by its key. **A name is never copied**: whoever shows one reads it from there, so a new name stands everywhere at once. The log alone keeps names as they were, and only those of people: to a place or a team it points by its key.

A person without a line in `belonging`, or with nothing in `legal_company`, belongs to the main one. So nobody is ever without, also somebody who came in a moment ago. `HERE` in `src/parts.ts` is the question that says it.
When a second legal company is added, that is written down for everybody. When one closes, it is written down for everybody who goes over to another one.

## How a step points to one

With a key that carries the company. Two ways, and the step chooses:

```sql
-- It may still point there after that one was closed, as an old record does.
foreign key (company, place) references place (company, id),
-- It has to point to an open one, as long as "here" is true. PostgreSQL then refuses to close a place that is still used.
here boolean default true check (here),
foreign key (company, place, here) references place (company, id, open)
```

What may be chosen is only what is open: `open` in `readParts()`. For a legal company only the first way is there: the lock below holds that it is open.

## How a step says that it uses one

Something that belongs to a team, such as a right or a job, has to go somewhere when that team closes. Such a step adds to `close` in `packages/records/src/parts.ts`:

1. It counts what hangs on the one that closes, and answers `asks` while nobody has said where it goes. The number gets a field there, in `PartDone` of `packages/shared/src/parts.ts`.
2. It moves it in the same work, before the one is closed, with a line in the log for each.
3. `Closing` in `apps/web/src/parts.tsx` asks where it goes.

With the second key above, a step that forgets this is told by PostgreSQL: nothing closes, and the page says that it did not work.

## What holds, and who holds it

| What holds | Who holds it |
|---|---|
| Nothing points into another company | The keys, which all carry the company |
| No team stands under itself, also over several and by two people at the same moment | The key `(company, above, above_level)`. A team stands one level under the one above it, so in a circle each would stand lower than itself. PostgreSQL moves the levels of all teams under one that moves |
| Teams stand on 20 levels at most | A check of the table, and `TEAM_LEVELS` |
| An open team stands under an open one | The key with `needs_open` |
| Nobody who works here belongs to a closed place or team | The keys with `here`. Whoever has left keeps what they had, and holds nothing open |
| There is always one legal company that is open and the main one | The app alone: `asFirst` lets every act wait for the one before it, at the same line as handing over does (`lockFirst`). So two never close the last two |
| Nobody comes in between who has to move and the closing, and is missed | `letIn` in `src/sign-in.ts` waits at that same line. **A step that lets somebody in does it through `letIn`** |
| Nothing is deleted, and no old name is lost | The role of the app has no right to delete any of it, nor to change `old_name` |

The app looks at all this first, to say in plain words what is wrong. Without that, PostgreSQL refuses it all the same, **but for the legal companies**: whoever writes SQL by hand with the role of the app can close the last one, or leave none as the main one.
PostgreSQL cannot hold that as simply as it holds the circle. `legal_company` is older than this, so it takes neither a guard nor a new rule in one go, and "there is always one" is a rule about lines that are missing, which no key can say.

## Names

- Two of one name are allowed. The app asks whether it is meant, by `plainName` in `packages/shared/src/parts.ts`: whatever the capitals, blanks and accents. It asks when one is added, renamed or opened again, also where the other one is closed.
- The name of today stands with the thing. What it was called before stands in `old_name`, with the moment it ended, by the clock. Whoever gives a name calls `keepOldName` first.
- The name of the whole company is that of its main legal one. When that one closes, the one that is chosen for its people takes its place.

## The log

`part-added`, `part-renamed`, `part-closed` and `part-opened` say which one it was. `team-moved` is a team that stands somewhere else, and `belonging-changed` somebody who belongs somewhere else, each with the one before and the new one.
A line carries the key, and the page shows the name of today and the one from then: `docs/reference/log.md`.

## Pressing something

The page makes the key of what it adds. The same press that comes twice makes one, and after a lost answer the page finds it again. Every press goes through `press` in `apps/web/src/press.ts`: `docs/reference/log.md`, "When it fails".

## The limits

- A wrong country of a place, or of a second legal company, cannot be changed: that one is closed and another one added. What follows from the country of the main one is changed in the settings.
- A closed team under another closed one is opened after that one.
- No drawing of the teams, which is step 74. No manager and nobody who leads a team: that stands on the record of each person.
- Step 9 adds the days: `belonging` has a key of its own, so its rule `once_a_person` can be taken away and a day added, and nothing that stands there is lost.
