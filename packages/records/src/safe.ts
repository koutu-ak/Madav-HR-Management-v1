// Reads a change before it runs, and says what it would lose or break. It lets through a short list of simple forms, each read to its end,
// and refuses everything else. A step that needs one more adds it here, with a test, and to the list in docs/reference/records.md.
// It is half of the check: src/compare.ts looks at what the change really does.
import { LIST, type Change } from './changes.ts';
import { APP_ROLE, COMPANY, NAMED_COMPANY } from './companies.ts';
import { refusedInGuard } from './guard-programs.ts';
import { MAKES_COMPANY } from './holds.ts';
import { NAMED_RULES } from './named.ts';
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

const NAME_STAYS = 'A table or a column keeps its name for good. What people read is the wording in packages/shared, and only that is changed.';
const TYPE_STAYS = `The type stays. What has to be narrower becomes a rule of the column. ${TWO_GOES}`;

export const says = {
  goneTable: (table: string) => `it removes the table ${table}, with everything that stands in it. ${TWO_GOES}`,
  goneColumn: (column: string) => `it removes the column ${column}, with everything that stands in it. ${TWO_GOES}`,
  rule: (table: string) => `it brings a new rule for lines that ${table} has already. One that breaks it would stop the change, or could not be changed any more. ${TWO_GOES}`,
  type: (column: string, was: string, is: string) => `it makes ${column} "${is}" where it was "${was}". Not everything that fitted before is sure to fit now. ${TYPE_STAYS}`,
  limited: (column: string, type: string) => `it fills ${column}, which is "${type}", from other columns. A line with more than fits there would stop the change. Take a type without a limit, such as text or numeric, and bring the limit as a check. ${TWO_GOES}`,
  guard: (table: string) => `it takes away or changes a guard of ${table}, which refuses what must never happen to its lines. That may be added, and it stays for good. It goes only together with its whole table.`,
  open: (table: string) => `it loosens what closes the companies off from each other in ${table}. That may be added, and it stays for good. It goes only together with its whole table.`,
  list: `it touches ${LIST}, the app's own list of what has run. No change may do that.`,
};

/** What is known while a change is read from its first statement to its last. */
interface Known {
  allowed: Allowed;
  /** Tables this change makes itself: nothing stands in them yet. */
  made: Set<string>;
  /** Columns this change adds itself, as "table.column", and whether they came with a rule. */
  added: Map<string, { ruled: boolean }>;
  fills: Fill[];
  /** The names its triggers give to the lines that went: "referencing old table as …". */
  handed: Set<string>;
}

/** A column that lines from before get filled from their other columns, as "table.column". */
export interface Fill {
  column: string;
  /** Where it is filled from one other column just as it stands: that one. */
  from?: string;
}

/** Everything in this change that loses information or can break on what is there already. Nothing found: an empty list. */
export function readingOf(change: Change, allowed: Allowed): string[] {
  return read(change, allowed).reasons;
}

/** What this change fills from other columns. Whether it fits there is seen with the types: src/compare.ts. */
export function fillsOf(change: Change): Fill[] {
  return read(change, { remove: new Set(), rule: new Set() }).fills;
}

function read(change: Change, allowed: Allowed): { reasons: string[]; fills: Fill[] } {
  const known: Known = { allowed, made: new Set(), added: new Map(), fills: [], handed: new Set() };
  const statements = statementsOf(change.sql);
  for (const statement of statements) {
    const at = find(statement, 'referencing', 'old', 'table', 'as');
    if (find(statement, 'create', 'trigger') === 0 && at > 0) known.handed.add(statement[at + 4]?.is ?? '');
  }
  const reasons = statements.flatMap((statement) => {
    if (statement.some(({ is }) => is.toLowerCase().includes(LIST))) return [says.list];
    if (find(statement, 'delete', 'from') >= 0) return ['it deletes lines. What was written down stays, or goes with its whole table or column in two safe goes: docs/reference/records.md.'];
    if (find(statement, 'truncate') === 0) return ['it empties a table. What was written down stays.'];
    if (find(statement, 'do', 'update') >= 0) return ['it writes over lines that are there already ("do update"). Say "do nothing" instead.'];
    return readStatement(new Reader(statement), known)
      ?? [`the check does not know "${statement.slice(0, 6).map(({ is }) => is).join(' ')} …" in this form. It lets through a few simple forms alone, listed in docs/reference/records.md. Write it as one of them, or teach the check: packages/records/src/safe.ts.`];
  });
  return { reasons, fills: known.fills };
}

/** Remembers a fill, unless every line gets a fixed value. */
function noteFill(known: Known, table: string, column: string, value: Token[]): void {
  const sources = columnsIn(value);
  if (sources.length) known.fills.push({ column: `${table}.${column}`, from: value.length === 1 ? `${table}.${sources[0]}` : undefined });
}

/** The reasons against a statement, or undefined where it is not one of the forms known here. */
function readStatement(read: Reader, known: Known): string[] | undefined {
  if (read.take('create', 'table')) return readCreateTable(read, known);
  if (read.take('create', 'unique', 'index')) return readIndex(read, known, true);
  if (read.take('create', 'index')) return readIndex(read, known, false);
  if (read.take('insert', 'into')) return readInsert(read);
  if (read.take('update')) return readUpdate(read, known);
  if (read.take('comment', 'on')) return readComment(read);
  if (read.take('create', 'policy')) return readPolicy(read);
  if (read.take('create', 'function')) return readGuard(read, known);
  if (read.take('create', 'trigger')) return readTrigger(read, known);
  if (read.take('drop', 'policy') || read.take('alter', 'policy')) {
    const table = new Reader(split(read.rest, 'on')[1] ?? []).table();
    return table ? [says.open(table)] : undefined;
  }
  if (read.take('grant')) return readGrant(read);
  if (read.take('drop', 'index')) return read.column() && read.ended ? [] : undefined;
  if (read.take('drop', 'table')) {
    read.take('if', 'exists');
    const table = read.table();
    if (!table) return undefined;
    if (!known.allowed.remove.has(table)) return [says.goneTable(table)];
    return read.ended ? [] : undefined;
  }
  if (read.take('alter', 'table')) {
    const table = read.table();
    if (!table) return undefined;
    const reasons: string[] = [];
    for (const part of split(read.rest, ',')) {
      const action = new Reader(part);
      const found = readAlter(table, action, known);
      if (!found) return undefined;
      reasons.push(...found);
    }
    return reasons;
  }
  return undefined;
}

function readCreateTable(read: Reader, known: Known): string[] | undefined {
  const perhaps = read.take('if', 'not', 'exists');
  const table = read.table();
  const inside = read.brackets();
  if (!table || !inside || !read.ended) return undefined;
  const right = split(inside, ',').every((part) => {
    const one = new Reader(part);
    return isRule(one) ? readRule(one) && one.ended : readColumn(one) && one.ended;
  });
  if (!right) return undefined;
  // One that is there already is left as it is, so it is not new.
  if (!perhaps) known.made.add(table);
  return [];
}

function readIndex(read: Reader, known: Known, unique: boolean): string[] | undefined {
  if (!read.take('on')) {
    if (!read.column() || !read.take('on')) return undefined;
  }
  const table = read.table();
  const inside = read.brackets();
  if (!table || !inside || !isPlain(inside)) return undefined;
  const where = read.take('where') ? read.rest : [];
  if (where.length ? !isPlain(where) : !read.ended) return undefined;
  if (!unique || known.made.has(table)) return [];
  return begun(known, table, [...columnsIn(inside), ...columnsIn(where)]) ? [] : [says.rule(table)];
}

/** Lines are written out one by one. Those that are there already stay as they are. */
function readInsert(read: Reader): string[] | undefined {
  if (!read.table()) return undefined;
  const columns = read.brackets();
  if ((columns && !isNames(columns)) || !read.take('values')) return undefined;
  do {
    const line = read.brackets();
    if (!line || !isPlain(line)) return undefined;
  } while (read.sign(','));
  if (read.take('on', 'conflict')) {
    const same = read.brackets();
    if ((same && !isNames(same)) || !read.take('do', 'nothing')) return undefined;
  }
  return read.ended ? [] : undefined;
}

// The one rule there is, word for word: the line belongs to the company that is named.
const RIGHT = statementsOf(NAMED_COMPANY)[0] ?? [];
// And that of the few tables of no company that show a line only to who names it, each with its own.
const BY_NAME = new Map(Object.entries(NAMED_RULES).map(([table, { sees, goes }]) => [table, { sees: statementsOf(sees)[0] ?? [], goes: goes === undefined ? undefined : statementsOf(goes)[0] }]));
// That of the table of the companies, which narrows what the app may make.
const MAKES = statementsOf(MAKES_COMPANY.rule)[0] ?? [];
const sameWords = (one: Token[], two: Token[]) => one.length === two.length && one.every(({ kind, is }, i) => kind === two[i]?.kind && is === two[i]?.is);

/** The rule that closes a table off. Any other form, for some people or some orders alone, could let more through. */
function readPolicy(read: Reader): string[] | undefined {
  if (!read.column() || !read.take('on')) return undefined;
  const table = read.table();
  // It lets nothing more through, and holds the role of the app alone: the app that still runs has no right to make a company.
  if (table === COMPANY && read.take('as', 'restrictive', 'for', 'insert', 'to', MAKES_COMPANY.role, 'with', 'check')) return sameWords(read.brackets() ?? [], MAKES) && read.ended ? [] : undefined;
  const named = table === undefined ? undefined : BY_NAME.get(table);
  // Taking out what has run out is the one thing that has a rule for itself, and only there.
  const right = named?.goes && read.take('for', 'delete') ? named.goes : named?.sees;
  const inside = new Reader(read.take('using') ? read.brackets() ?? [] : []);
  if (named) return read.ended && right && sameWords(inside.rest, right) ? [] : undefined;
  if (!table || !read.ended || !inside.take(table === COMPANY ? 'id' : COMPANY) || !inside.sign('=')) return undefined;
  return sameWords(inside.rest, RIGHT) ? [] : undefined;
}

/** The app's role may read and write lines. Emptying a table, or handing rights on, is not among it. */
function readGrant(read: Reader): string[] | undefined {
  do {
    if (!['select', 'insert', 'update', 'delete'].some((may) => read.take(may))) return undefined;
  } while (read.sign(','));
  return read.take('on') && read.table() && read.take('to', APP_ROLE) && read.ended ? [] : undefined;
}

// What the program of a guard may call, beside what only works something out.
const GUARD_CALLS = ['count', 'min', 'max', 'bool_and', 'exists', 'values', 'extract', 'epoch', 'clock_timestamp', 'make_interval', 'to_char', 'sha256', 'convert_to', 'jsonb_build_array', 'jsonb_build_object', 'pg_trigger_depth', 'where', 'conflict', 'set_config', 'current_setting', 'pg_current_xact_id', 'encode'];

/** The program of a guard: it runs only behind a trigger, with the rights of whoever asks. What may stand in it: src/guard-programs.ts. */
function readGuard(read: Reader, known: Known): string[] | undefined {
  const name = read.column();
  if (!name || read.brackets()?.length !== 0 || !read.take('returns', 'trigger', 'language', 'plpgsql', 'as')) return undefined;
  const [body, ...more] = read.rest;
  if (more.length || body?.kind !== 'value' || !body.is.startsWith('$$') || !body.is.endsWith('$$') || body.is.length < 4) return undefined;
  const calls = new Set([...WORKS, ...JOINS, ...GUARD_CALLS]);
  const refused = refusedInGuard(statementsOf(body.is.slice(2, -2)), { tables: known.made, handed: known.handed, calls });
  return refused === undefined ? [] : [`the check does not know "${refused}" at its place in the program of the guard ${name}. A guard reads and writes only tables that this change makes, and says only what is on a short list: packages/records/src/guard-programs.ts.`];
}

/** A guard stands before a table from its first day. On an older one it could stop the app that still runs. */
function readTrigger(read: Reader, known: Known): string[] | undefined {
  if (!read.column() || !(read.take('before') || read.take('after'))) return undefined;
  do {
    if (!['insert', 'update', 'delete', 'truncate'].some((what) => read.take(what))) return undefined;
  } while (read.take('or'));
  const table = read.take('on') ? read.table() : undefined;
  if (!table || !known.made.has(table)) return undefined;
  if (read.take('referencing', 'old', 'table', 'as') && !read.column()) return undefined;
  if (!read.take('for', 'each', 'row') && !read.take('for', 'each', 'statement')) return undefined;
  return read.take('execute', 'function') && read.column() && read.brackets()?.length === 0 && read.ended ? [] : undefined;
}

function readComment(read: Reader): string[] | undefined {
  if (read.take('table')) { if (!read.table()) return undefined; } else if (!read.take('column') || !read.table() || !read.sign('.') || !read.column()) return undefined;
  return read.take('is') && read.value() && read.ended ? [] : undefined;
}

/** An update may fill the columns this change adds itself, or one that is still empty. Anything else would be written over. */
function readUpdate(read: Reader, known: Known): string[] | undefined {
  const table = read.table();
  if (!table || !read.take('set')) return undefined;
  const [values = [], where, ...more] = split(read.rest, 'where');
  if (more.length || (where && !isPlain(where))) return undefined;
  const parts = split(values, ',').map((part) => {
    const one = new Reader(part);
    const column = one.column();
    return column && one.sign('=') && isPlain(one.rest) ? { column, value: one.rest } : undefined;
  });
  const reasons: string[] = [];
  for (const part of parts) {
    if (!part) return undefined;
    const { column, value } = part;
    const name = `${table}.${column}`;
    const own = known.added.get(name);
    if (known.made.has(table)) continue;
    noteFill(known, table, column, value);
    if (own?.ruled) reasons.push(`it fills ${name}, which has a rule from its first day. A line that breaks it would stop the change. Fill the column now, and bring the rule later. ${TWO_GOES}`);
    else if (!own && !(parts.length === 1 && isEmpty(where ?? [], column))) reasons.push(`it writes over ${name}. Only what is still empty may be filled, one column at a time: "update ${table} set ${column} = … where ${column} is null", and nothing more in the condition.`);
  }
  return reasons;
}

/** The whole condition says that this very column is empty. */
function isEmpty(condition: Token[], column: string): boolean {
  const read = new Reader(condition);
  return read.column() === column && read.take('is', 'null') && read.ended;
}

function readAlter(table: string, read: Reader, known: Known): string[] | undefined {
  const made = known.made.has(table);
  if (read.take('add')) {
    if (isRule(read)) {
      const columns = readRule(read);
      if (!columns || !read.ended) return undefined;
      return made || begun(known, table, columns) ? [] : [says.rule(table)];
    }
    read.take('column');
    const column = readColumn(read);
    if (!column || !read.ended) return undefined;
    known.added.set(`${table}.${column.name}`, { ruled: column.ruled });
    if (made) return [];
    if (column.workedOut) noteFill(known, table, column.name, column.workedOut);
    return againstOlderLines(table, column);
  }
  if (read.take('alter')) {
    read.take('column');
    const column = read.column();
    if (!column) return undefined;
    if (read.take('drop', 'not', 'null') || read.take('drop', 'default')) return read.ended ? [] : undefined;
    if (read.take('set', 'default')) return readDefault(read) && read.ended ? [] : undefined;
    if (read.take('set', 'not', 'null')) {
      if (!read.ended) return undefined;
      return made || begun(known, table, [column]) ? [] : [says.rule(table)];
    }
    if (!read.take('set', 'data', 'type') && !read.take('type')) return undefined;
    if (find(read.rest, 'using') >= 0) return [`it writes ${table}.${column} over in another form ("using"). ${TYPE_STAYS}`];
    // Whether the new type holds everything the old one held is seen when the change runs: src/compare.ts.
    return readType(read) && read.ended ? [] : undefined;
  }
  if (read.take('enable', 'row', 'level', 'security') || read.take('force', 'row', 'level', 'security')) return read.ended ? [] : undefined;
  if (read.take('enable', 'always', 'trigger')) return read.column() && read.ended ? [] : undefined;
  if (read.take('disable', 'row', 'level', 'security') || read.take('no', 'force', 'row', 'level', 'security')) return [says.open(table)];
  if (read.take('drop', 'constraint')) return read.column() && read.ended ? [] : undefined;
  if (read.take('drop')) {
    read.take('column');
    read.take('if', 'exists');
    const column = read.column();
    if (!column) return undefined;
    if (!known.allowed.remove.has(`${table}.${column}`)) return [says.goneColumn(`${table}.${column}`)];
    return read.ended ? [] : undefined;
  }
  if (read.take('rename')) return [`it gives something in ${table} another name. The app that still runs asks for the old one and finds nothing. ${NAME_STAYS}`];
  return undefined;
}

const begun = (known: Known, table: string, columns: string[]) => columns.length > 0 && columns.every((column) => known.allowed.rule.has(`${table}.${column}`));

interface Column {
  name: string;
  /** It came with a rule its lines have to keep. */
  ruled: boolean;
  needed: boolean;
  /** No two lines may have the same. */
  single: boolean;
  /** It names a line in another table. */
  names: boolean;
  /** What a line gets that brings nothing: the same as every other, one of its own, or something worked out from its other columns. */
  filled?: 'same' | 'own' | 'worked out';
  workedOut?: Token[];
  /** Its check looks at other columns too. */
  wide: boolean;
}

/** Why a new column can stop at a line that is there already. */
function againstOlderLines(table: string, column: Column): string[] {
  const name = `${table}.${column.name}`;
  if (column.wide || (column.filled === 'worked out' && column.ruled)) return [says.rule(table)];
  if (column.needed && !column.filled) return [`the lines that are there already have nothing for ${name}, and it may not be empty. Give it a "default", or let it be empty.`];
  if ((column.single && column.filled === 'same') || (column.names && column.filled)) return [`every line that is there already gets its ${name} by itself, and its rule may not allow that. Leave the "default" out, and let it be empty.`];
  return [];
}

/** A column as it is written in "create table" and behind "add column". */
function readColumn(read: Reader): Column | undefined {
  const name = read.column();
  if (!name || !readType(read)) return undefined;
  const column: Column = { name, ruled: false, needed: false, single: false, names: false, wide: false };
  while (!read.ended) {
    const called = read.take('constraint');
    if (called && !read.column()) return undefined;
    if (read.take('not', 'null')) column.ruled = column.needed = true;
    else if (read.take('primary', 'key')) column.ruled = column.needed = column.single = true;
    else if (read.take('unique')) column.ruled = column.single = true;
    else if (read.take('check')) {
      const inside = read.brackets();
      if (!inside || !isPlain(inside)) return undefined;
      column.ruled = true;
      column.wide ||= columnsIn(inside).some((one) => one !== name);
    } else if (read.take('references')) {
      if (!readReference(read)) return undefined;
      column.ruled = column.names = true;
    } else if (called) return undefined;
    else if (read.take('null')) { /* it may be empty, as it may without the word */ }
    else if (read.take('default')) {
      column.filled = readDefault(read);
      if (!column.filled) return undefined;
    } else if (read.take('generated', 'always', 'as', 'identity') || read.take('generated', 'by', 'default', 'as', 'identity')) column.filled = 'own';
    else if (read.take('generated', 'always', 'as')) {
      const inside = read.brackets();
      if (!inside || !isPlain(inside) || !read.take('stored')) return undefined;
      column.filled = 'worked out';
      column.workedOut = inside;
    } else return undefined;
  }
  return column;
}

/** "references table (column)", and what happens to the line when that one changes or goes. */
function readReference(read: Reader): boolean {
  if (!read.table()) return false;
  const columns = read.brackets();
  if (columns && !isNames(columns)) return false;
  // What stands in the key moves along when it changes there. Nothing is lost by it, and a line that may not follow stops that change.
  read.take('on', 'update', 'cascade');
  if (!read.take('on', 'delete')) return true;
  return read.take('cascade') || read.take('restrict') || read.take('no', 'action') || read.take('set', 'null');
}

function readDefault(read: Reader): Column['filled'] {
  for (const own of ['gen_random_uuid', 'uuidv4', 'uuidv7']) {
    if (read.take(own)) return read.brackets()?.length === 0 ? 'own' : undefined;
  }
  if (read.take('now')) return read.brackets()?.length === 0 ? 'same' : undefined;
  if (['true', 'false', 'current_date', 'current_timestamp'].some((word) => read.take(word))) return 'same';
  read.sign('-');
  return read.value() ? 'same' : undefined;
}

const TYPES = ['smallint', 'integer', 'int', 'bigint', 'numeric', 'real', 'double precision', 'boolean', 'text', 'varchar', 'character varying', 'uuid', 'jsonb', 'bytea',
  'date', 'time', 'timestamptz', 'timestamp with time zone', 'timestamp without time zone', 'timestamp'].map((type) => type.split(' '));

function readType(read: Reader): boolean {
  if (!TYPES.some((type) => read.take(...type))) return false;
  const size = read.brackets();
  return !size || /^\d+(,\d+)?$/.test(size.map(({ is }) => is).join(''));
}

const isRule = (read: Reader) => read.rest[0]?.kind === 'word' && ['constraint', 'primary', 'unique', 'check', 'foreign'].includes(read.rest[0].is);

/** A rule that stands by itself, in "create table" or behind "add". Gives back the columns it is about. */
function readRule(read: Reader): string[] | undefined {
  if (read.take('constraint') && !read.column()) return undefined;
  const foreign = read.take('foreign', 'key');
  if (foreign || read.take('primary', 'key') || read.take('unique')) {
    const columns = read.brackets();
    if (!columns || !isNames(columns)) return undefined;
    if (foreign && !(read.take('references') && readReference(read))) return undefined;
    return columnsIn(columns);
  }
  const inside = read.take('check') ? read.brackets() : undefined;
  return inside && isPlain(inside) ? columnsIn(inside) : undefined;
}

/** Plain names with commas between them. */
const isNames = (tokens: Token[]) => split(tokens, ',').every((part) => { const one = new Reader(part); return one.column() !== undefined && one.ended; });

// What only works something out. None of them changes anything.
const WORKS = ['lower', 'upper', 'normalize', 'trim', 'btrim', 'length', 'char_length', 'left', 'right', 'replace', 'coalesce', 'nullif', 'concat', 'round', 'greatest', 'least', 'now', 'gen_random_uuid', 'uuidv4', 'uuidv7'];
const JOINS = ['and', 'or', 'not', 'in', 'is', 'null', 'true', 'false', 'like', 'ilike', 'between', 'distinct', 'case', 'when', 'then', 'else', 'end', 'current_date', 'current_timestamp'];
// Each of these begins something more than a plain value, a query above all.
const MORE = ['select', 'with', 'table', 'values', 'from', 'where', 'set', 'returning', 'using', 'insert', 'update', 'delete', 'merge', 'collate', 'over', 'operator', 'array', 'row', 'any', 'all', 'some', 'exists', 'cast'];

/** A value or a condition worked out from the line itself, with nothing but the words above, texts, numbers and columns. */
function isPlain(tokens: Token[]): boolean {
  return tokens.length > 0 && tokens.every((token, i) => {
    const calls = tokens[i + 1]?.kind === 'sign' && tokens[i + 1]?.is === '(';
    if (token.kind === 'value') return true;
    if (token.kind === 'sign') return '(),+-*/<>=!|%~'.includes(token.is);
    if (token.kind === 'quoted') return !calls && /^[a-z_][a-z0-9_]*$/.test(token.is);
    if (MORE.includes(token.is) || !/^[a-z_][a-z0-9_]*$/.test(token.is)) return false;
    return !calls || WORKS.includes(token.is) || JOINS.includes(token.is);
  });
}

const columnsIn = (tokens: Token[]) => tokens.filter((token, i) => token.kind === 'quoted' || (token.kind === 'word' && !JOINS.includes(token.is) && !(tokens[i + 1]?.kind === 'sign' && tokens[i + 1]?.is === '('))).map(({ is }) => is);
