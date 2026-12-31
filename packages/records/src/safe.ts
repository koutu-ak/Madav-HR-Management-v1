// Reads a change before it runs, and says what it would lose or break. What it does not know, it refuses.
// It is half of the check: src/compare.ts looks at what the change really does. Both: docs/reference/records.md.
import type { Change } from './changes.ts';
import { find, Reader, split, statementsOf, type Token } from './statements.ts';

/** What a change may do because an earlier one began it, in a version that is merged. */
export interface Allowed {
  /** Tables, and columns as "table.column". */
  remove: Set<string>;
  /** Columns that may get a rule their older lines have to keep. */
  rule: Set<string>;
}

interface Go { which: 'first' | 'second'; what: 'remove' | 'rule'; names: string[]; begun?: number }

const FORM = 'It is written "-- first go: remove person.nickname", and later "-- second go: remove person.nickname, begun in 0005". For a rule, "rule" stands in the place of "remove".';
const TWO_GOES = 'It takes two safe goes, in docs/reference/records.md.';

function goesOf(change: Change): { goes: Go[]; wrong: string[] } {
  const goes: Go[] = [];
  const wrong: string[] = [];
  for (const line of change.sql.split('\n')) {
    if (!/^\s*--\s*(first|second)\s+go\b/i.test(line)) continue;
    const [, which, what, names, begun] = /^\s*-- (first|second) go: (remove|rule) ([\w.]+(?:, [\w.]+)*?)(?:, begun in (\d{4}))?\s*$/.exec(line) ?? [];
    if (!names || (which === 'second') !== Boolean(begun)) wrong.push(`the line "${line.trim()}" cannot be read. ${FORM}`);
    else goes.push({ which: which as Go['which'], what: what as Go['what'], names: names.split(', '), begun: begun ? Number(begun) : undefined });
  }
  return { goes, wrong };
}

/** What this change may do, and what is wrong with the lines that say so. `merged`: the changes that are on main. */
export function allowedIn(change: Change, merged: Change[]): { allowed: Allowed; wrong: string[] } {
  const { goes, wrong } = goesOf(change);
  const allowed: Allowed = { remove: new Set(), rule: new Set() };
  for (const go of goes) {
    if (go.which === 'first') continue;
    const number = String(go.begun).padStart(4, '0');
    const first = merged.find((one) => one.number === go.begun);
    if (!first) { wrong.push(`it says that ${number} began this, and no change with that number is merged. The first go is merged by itself, before the second one.`); continue; }
    const begun = goesOf(first).goes.filter((one) => one.which === 'first' && one.what === go.what).flatMap((one) => one.names);
    for (const name of go.names) {
      if (begun.includes(name)) allowed[go.what].add(name);
      else wrong.push(`it says that ${number} began to ${go.what === 'remove' ? 'remove' : 'bring the rule for'} ${name}, but ${first.file} does not say so.`);
    }
  }
  return { allowed, wrong };
}

export const says = {
  goneTable: (table: string) => `it removes the table ${table}, with everything that stands in it. ${TWO_GOES}`,
  goneColumn: (column: string) => `it removes the column ${column}, with everything that stands in it. ${TWO_GOES}`,
  rule: (table: string) => `it brings a new rule for lines that ${table} has already. One that breaks it would stop the change, or could not be changed any more. ${TWO_GOES}`,
};

/** Everything in this change that loses information or can break on what is there already. Nothing found: an empty list. */
export function readingOf(change: Change, allowed: Allowed): string[] {
  const reasons: string[] = [];
  const made = new Set<string>();    // tables this change makes itself: nothing stands in them yet
  const added = new Set<string>();   // columns this change adds itself, as "table.column"
  for (const statement of statementsOf(change.sql)) {
    const read = new Reader(statement);
    const unknown = () => { reasons.push(`the check does not know "${statement.slice(0, 5).map(({ is }) => is).join(' ')} …", and lets through only what it knows to be safe. Write it another way, or teach the check: packages/records/src/safe.ts.`); };
    if (find(statement, 'delete', 'from') >= 0) reasons.push('it deletes lines. What was written down stays, or goes with its whole table or column in two safe goes: docs/reference/records.md.');
    else if (find(statement, 'do', 'update') >= 0) reasons.push('it writes over lines that are there already ("do update"). Say "do nothing" instead.');
    else if (read.take('truncate')) reasons.push('it empties a table. What was written down stays.');
    else if (read.take('create', 'table')) {
      const perhaps = read.take('if', 'not', 'exists');
      const table = read.name();
      if (!perhaps) made.add(table);
    } else if (read.take('create', 'type') || read.take('comment', 'on') || read.take('insert', 'into') || read.take('drop', 'index')) { /* nothing is lost */ }
    else if (read.take('create', 'index') || read.take('create', 'unique', 'index')) {
      if (find(statement, 'concurrently') >= 0) reasons.push('"concurrently" does not go together with a change that is kept whole or not at all. Leave the word out.');
      const on = find(statement, 'on');
      const target = new Reader(statement.slice(on + 1));
      target.take('only');
      const table = target.name();
      if (statement[1]?.is === 'unique' && !made.has(table) && !isBegun(allowed, table, target.rest)) reasons.push(says.rule(table));
    } else if (read.take('drop', 'table')) {
      read.take('if', 'exists');
      do {
        const table = read.name();
        if (!allowed.remove.has(table)) reasons.push(says.goneTable(table));
      } while (read.sign(','));
    } else if (read.take('update')) {
      const why = readUpdate(read, made, added);
      if (why) reasons.push(why);
    } else if (read.take('alter', 'table')) {
      read.take('if', 'exists');
      read.take('only');
      const table = read.name();
      for (const part of split(read.rest, ',')) {
        const why = readAlter(table, new Reader(part), made.has(table), added, allowed);
        if (why === 'unknown') unknown(); else if (why) reasons.push(why);
      }
    } else unknown();
  }
  return reasons;
}

const isBegun = (allowed: Allowed, table: string, words: Token[]) => words.some(({ is }) => allowed.rule.has(`${table}.${is}`));

function readAlter(table: string, read: Reader, made: boolean, added: Set<string>, allowed: Allowed): string | undefined {
  if (read.take('add')) {
    const isRule = !read.take('column') && /^(constraint|primary|unique|check|foreign|exclude|not)$/.test(read.rest[0]?.kind === 'word' ? read.rest[0].is : '');
    if (isRule) return made || isBegun(allowed, table, read.rest) ? undefined : says.rule(table);
    const perhaps = read.take('if', 'not', 'exists');
    const column = `${table}.${read.name()}`;
    if (!perhaps) added.add(column);
    if (made) return undefined;
    const has = (...words: string[]) => find(read.rest, ...words) >= 0;
    const filled = has('generated') || has('gen_random_uuid') || has('uuidv4') || has('uuidv7');   // each line gets one of its own
    if ((has('not', 'null') || has('primary', 'key')) && !has('default') && !filled) return `the lines that are there already have nothing for ${column}, and it may not be empty. Give it a "default", or let it be empty.`;
    if ((has('unique') || has('primary', 'key') || has('references')) && has('default') && !filled) return `every line that is there already gets the same ${column}, and its rule may not allow that. Leave the "default" out, and let it be empty.`;
    return undefined;
  }
  if (read.take('alter')) {
    read.take('column');
    const column = `${table}.${read.name()}`;
    if (read.take('drop', 'not', 'null') || read.take('drop', 'default') || read.take('set', 'default')) return undefined;
    if (read.take('set', 'not', 'null')) return made || allowed.rule.has(column) ? undefined : says.rule(table);
    if (read.take('set', 'data', 'type') || read.take('type')) {
      // Whether the new type holds everything the old one held is seen when the change runs: src/compare.ts.
      return find(read.rest, 'using') < 0 || made ? undefined : `it writes ${column} over in another form ("using"). Add a new column beside it and fill that one. The old one goes later. ${TWO_GOES}`;
    }
    return 'unknown';
  }
  if (read.take('drop', 'constraint') || read.take('rename', 'constraint')) return undefined;
  if (read.take('drop')) {
    read.take('column');
    read.take('if', 'exists');
    const column = `${table}.${read.name()}`;
    return allowed.remove.has(column) ? undefined : says.goneColumn(column);
  }
  if (read.take('rename')) return `it gives something in ${table} another name. The app that still runs asks for the old one and finds nothing. Add the new one beside it and fill it. The old one goes later. ${TWO_GOES}`;
  return 'unknown';
}

/** An update may fill what this change adds itself, and what is still empty. Anything else would be written over. */
function readUpdate(read: Reader, made: Set<string>, added: Set<string>): string | undefined {
  read.take('only');
  const table = read.name();
  if (made.has(table)) return undefined;
  const set = split(read.rest, 'set').slice(1).flat();
  const [values = [], ...conditions] = split(set, 'where');
  const [assigned = []] = split(values, 'from');
  const where = split(conditions.flat(), 'returning')[0] ?? [];
  const empty = split(where, 'or').length > 1 ? [] : split(where, 'and').map(emptyColumn);
  for (const part of split(assigned, ',')) {
    const column = new Reader(part).name();
    if (!column) return `it changes ${table} in a way the check cannot read. Write "set column = value", one for each column.`;
    if (!added.has(`${table}.${column}`) && !empty.includes(column)) return `it writes over ${table}.${column}. Only what is still empty may be filled: add "where ${column} is null". What has to change goes into a new column.`;
  }
  return undefined;
}

/** The column, where the condition says exactly "column is null". */
function emptyColumn(condition: Token[]): string | undefined {
  const read = new Reader(condition);
  const name = read.name().split('.').at(-1);
  return read.take('is', 'null') && !read.rest.length ? name : undefined;
}
