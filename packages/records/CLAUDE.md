# records

What this part does: it alone touches the stored information, in PostgreSQL 18.

- Other parts use it only through `src/index.ts`, its front door. No SQL stands anywhere else.
- Plain SQL through `pg`. A value is always handed over as a parameter, never put into the text of a question.
- Every wait has a limit, and a lost connection never ends the process.
- `src/shape.sql` is the shape of the records. It can run twice without harm.
- `src/trying.ts` starts a PostgreSQL for trying and for tests alone, with the package `embedded-postgres`. The server never calls it in real use.
- Tests run against that real PostgreSQL, never a stand-in, and always stop it in `after`.
- Its checks: `node --test "packages/records/test/*.test.ts"`
