# The records, and how their shape changes

The records are the stored information, in PostgreSQL 18. `packages/records` alone touches them.
Their shape, the tables and columns, changes with nearly every step. A change never loses information, and never stops the app.

## A change

A numbered file in `packages/records/src/changes/`, such as `0002-tone-of-the-greeting.sql`: four digits, a name in small letters, plain SQL.

To make one:

1. Merge `main` first, and take the next free number. No number twice, no gap.
2. Write it. A comment at the top says what it is for. No `begin` and no `commit`: it is kept whole or not at all by itself.
3. Fill what is new in `packages/records/src/made-up.sql`: a made-up line for each table, and something in each column.
   For a new thing the app answers, a line `-- ask: /api/…` there.
4. Try it, as below.

A change that is merged is never edited, renamed or taken away. What was wrong in it is mended by a new one.
Another pull request can merge a change with the same number first. So `main` is merged once more right before the end.

## How they run

At its start the app runs what is missing, beside the answering (`apps/server/src/shaping.ts`). `npm start` does it before it opens.

1. It asks PostgreSQL for one lock. A second copy of the app waits for it, up to a minute, and finds the changes done.
2. It compares the files with the table `shape_changes`: number, name, a mark of the content, and when it ran.
3. It runs each missing change in one transaction, together with its line in that table.

| What happens | What the app does |
|---|---|
| The records are away | It stays up, says so on the page, and tries again every 3 seconds |
| A table is in use for more than 2 seconds | The change gives way, nothing of it is kept, and it is tried again after 30 seconds |
| A change is wrong, or takes more than a minute | Nothing of it is kept, those after it do not run, and its file name stands in the server's log. The app goes on with the old shape. It is tried again only at the next start |
| A change that ran was edited, a number is there twice, or one is missing | Nothing runs, and the file is named in the log |
| The records are newer than the app, because the version before was brought back | No fault. The app runs |

What the app can answer with the shape that is there, it answers. What it cannot, it says as when the records are away.
So new code has to bear the old shape for a while, and the old code the new one.

**The list**: `node apps/server/src/changes.ts` prints each change and when it ran. It reads the records that `DATABASE_URL` names, and changes nothing.
While `npm start` runs, typing `changes` there prints the same.

## What a change may say

The check lets through these simple forms, each read to its end, and refuses everything else. Names are plain: small letters, digits and `_`.

| Form | With |
|---|---|
| `create table t (…)` | columns with a known type, `not null`, `default`, `unique`, `check`, `references`, `generated`; and rules of its own |
| `create index on t (…)`, `drop index i` | `unique` on a new table only, or in a second go |
| `alter table t add column c …` | as above. On a table that is there already, see what is refused below |
| `alter table t alter column c …` | `drop not null`, `drop default`, `set default`, `type` with a wider type |
| `alter table t drop constraint r` | |
| `insert into t (…) values (…)` | `on conflict (…) do nothing` |
| `update t set c = … where c is null` | one column, and nothing more in the condition. A column that is new in the same change needs no condition |
| `comment on table t is '…'`, `comment on column t.c is '…'` | |

A value is a text, a number, a column of the same line, or one of a few functions that only work something out. No query stands inside.
A step that needs one form more adds it to `packages/records/src/safe.ts`, with a test, and to this list.

## What is refused, and what to do instead

| Refused | Instead |
|---|---|
| Removing a table or a column | Two safe goes |
| Another name, a narrower type, or a type written over with `using` | A new column beside the old one, as below |
| Deleting lines, emptying a table, writing over what stands there | A new column. Only what is still empty may be filled |
| A new rule for older lines: not empty, one of a kind, a check, a line needed in another table. Also on a column worked out from older ones | A rule that comes with a new, empty column or a new table is fine. Otherwise two safe goes |
| A new column that may not be empty and has no `default` | Give it a `default`, or let it be empty |
| Anything that touches `shape_changes`, the app's own list | Nothing. It is the app's alone |
| A sign nobody sees, such as a lone carriage return | Take it out. PostgreSQL can end a comment there |

## Another name or another type

**A column is not renamed.** Its name is for the program alone. What people read stands in `packages/shared`, and changes there.

Where a column has to hold something else, a new one is added beside it, and **the old one stays**:

1. The change adds the new column, empty: `alter table person add column mobile text;`. It is not filled from the old one.
2. The new app writes the new column, and reads it. Where the new one is empty, it reads the old one: `coalesce(mobile, phone)`.

While the update goes live, the older app still writes the old column. Because nothing was copied, what it writes there is seen by the new one too.
Where both apps change the same line in those minutes, the new column is shown, and the other value still stands in the old one.
A copy would go out of date in those minutes, and nobody would notice. So nothing is copied, and the old column is not removed afterwards: it holds what the new one does not.

## The two safe goes

**To remove something** whose information may go for good. An example: `person.nickname`.

1. The first go, merged by itself. The app no longer reads or writes it. A change says so in a line of its own:

   ```
   -- first go: remove person.nickname
   alter table person alter column nickname drop not null;
   ```

   The second line is there only where the column may not be empty: the new app leaves it empty. Several names stand with a comma and a space between them.
2. The second go, in a later pull request. It names the change that began it, and takes the column out of `made-up.sql` too:

   ```
   -- second go: remove person.nickname, begun in 0005
   alter table person drop column nickname;
   ```

**To bring a rule to an older column.** The same, with `rule` in the place of `remove`:

1. The app keeps to the rule in everything it writes, and the change fills what is empty: `-- first go: rule person.phone`.
2. `-- second go: rule person.phone, begun in 0005`, and the rule. Every older column in the rule is named.
   Look first whether a line in the real records breaks it. Such a line stops the change: nothing is lost, but the changes after it wait too.

The first go has to be live everywhere before the second one goes live.

## The trial

`packages/records/src/trial.ts`, with its work in `src/try-changes.ts`. GitHub runs it for every pull request (`.github/workflows/records.yml`), and says at the file why something is refused.
The check `records` is always there, and green only when the trial ran and passed. The trial prints what it tried, and is red when a part of it was not tried.

1. What is merged is still as it was, and the numbers are right.
2. The text of each new change is read (`src/safe.ts`).
3. Every change runs on empty records. Then the made-up information goes in, and a table or a column that nothing fills is refused.
4. The version on `main` shapes and fills records of its own, and its app runs on them. Each new change runs there.
   The shape and everything that stood there are compared before and after (`src/compare.ts`), the app's own list among it.
5. The app of `main` is asked again, as it runs and once more after a new start. Its answers have to be the same as before.

In a session, with a copy of `main` beside the project:

```
git fetch origin main
git worktree add --detach ../main origin/main
node ../main/tools/setup.mjs
node packages/records/src/trial.ts ../main
```

Not in it yet: the app of `main` is only asked, it does not write anything. The app has nothing yet that a page can write.
