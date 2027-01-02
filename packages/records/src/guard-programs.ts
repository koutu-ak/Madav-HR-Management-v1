// Reads the program of a guard, which runs behind a trigger: docs/reference/log.md. What may stand there is a short list, and everything else is refused.
import { split, type Token } from './statements.ts';

/** What the program may name and call. */
export interface GuardWords {
  /** Tables this change makes itself. It reads and writes no other. */
  tables: Set<string>;
  /** Names a trigger of this change gives to the lines that went. They can only be read. */
  handed: Set<string>;
  calls: Set<string>;
}

// Wherever one of these stands, it could reach a table, or do something, that the reading below does not see.
const NEVER = ['table', 'with', 'execute', 'merge', 'copy', 'call', 'perform', 'lateral', 'only', 'loop'];
const isWord = (token: Token | undefined, ...words: string[]) => token?.kind === 'word' && words.includes(token.is);
const isSign = (token: Token | undefined, sign: string) => token?.kind === 'sign' && token.is === sign;
const isName = (token: Token | undefined): boolean => token?.kind === 'word' && /^[a-z_][a-z0-9_]*$/.test(token.is);

/** The word at which the reading stops, because nothing on the short list allows it there. Undefined: all of it is known. `statements`: the program, taken apart where a semicolon stands. */
export function refusedInGuard(statements: Token[][], words: GuardWords): string | undefined {
  let declares = false;
  for (const statement of statements) {
    let rest = statement;
    if (isWord(rest[0], 'declare')) { declares = true; rest = rest.slice(1); }
    if (declares && !isWord(rest[0], 'begin')) {
      // A name, its type, and perhaps what it begins with.
      const [type = [], ...value] = split(rest, '=');
      const strange = type.find((token, i) => !isName(token) && !(i > 1 && (isSign(token, '.') || isSign(token, ':')))) ?? (type.length < 2 || value.length > 1 ? rest[0] : undefined);
      const refused = strange?.is ?? refusedIn(value.flat(), words);
      if (refused !== undefined) return refused;
      continue;
    }
    // What stands before an order: the beginning, a condition, and what is done otherwise.
    for (;;) {
      if (isWord(rest[0], 'begin')) { declares = false; rest = rest.slice(1); } else if (isWord(rest[0], 'else')) rest = rest.slice(1);
      else if (isWord(rest[0], 'if', 'elsif')) {
        const then = endOfCondition(rest);
        const refused = then < 0 ? rest[0]?.is : refusedIn(rest.slice(1, then), words);
        if (refused !== undefined) return refused;
        rest = rest.slice(then + 1);
      } else break;
    }
    const refused = refusedOrder(rest, words);
    if (refused !== undefined) return refused;
  }
  return undefined;
}

/** The "then" that belongs to an "if", and to no "case" in it. */
function endOfCondition(tokens: Token[]): number {
  let cases = 0;
  return tokens.findIndex((token) => {
    if (isWord(token, 'case')) cases += 1;
    if (isWord(token, 'end')) cases -= 1;
    return cases === 0 && isWord(token, 'then');
  });
}

function refusedOrder(order: Token[], words: GuardWords): string | undefined {
  const [first, second, third] = order;
  if (!first) return 'begin';
  if (isWord(first, 'end')) return order.length === 1 || (order.length === 2 && isWord(second, 'if')) ? undefined : second?.is;
  if (isWord(first, 'return', 'select')) return refusedIn(order.slice(1), words);
  if (isWord(first, 'raise')) return isWord(second, 'exception') && third?.kind === 'value' ? refusedIn(order.slice(3).filter((token) => !isWord(token, 'using')), words) : second?.is ?? first.is;
  if (isWord(first, 'insert') && isWord(second, 'into')) return refusedWriting(order.slice(2), words);
  if (isWord(first, 'delete') && isWord(second, 'from')) return refusedWriting(order.slice(2), words);
  if (isWord(first, 'update')) return refusedWriting(order.slice(1), words);
  // "name := …" or "new.name := …"
  const at = order.findIndex((token) => isSign(token, ':'));
  const sets = (at === 1 || (at === 3 && isSign(second, '.'))) && isName(first) && isSign(order[at + 1], '=');
  return sets ? refusedIn(order.slice(at + 2), words) : first.is;
}

/** The table named here, where it is one of these and nothing more is hung onto its name. Otherwise the name that is refused. */
function tableIn(tokens: Token[], known: Set<string>[]): { rest: Token[]; refused?: string } {
  const [table, ...rest] = isWord(tokens[0], 'public') && isSign(tokens[1], '.') ? tokens.slice(2) : tokens;
  const right = table?.kind === 'word' && known.some((names) => names.has(table.is)) && !isSign(rest[0], '.');
  return right ? { rest } : { rest, refused: table?.is ?? 'from' };
}

function refusedWriting(order: Token[], words: GuardWords): string | undefined {
  const { rest, refused } = tableIn(order, [words.tables]);
  return refused ?? refusedIn(rest, words);
}

/** "old.words is distinct from new.words", "extract(epoch from new.at)" and "trim(both from new.words)": what stands behind this "from" is a value. */
function namesNoTable(tokens: Token[], from: number): boolean {
  if (isWord(tokens[from - 1], 'distinct')) return isWord(tokens[isWord(tokens[from - 2], 'not') ? from - 3 : from - 2], 'is');
  // The bracket it stands in, and what is called there.
  let depth = 0;
  for (let i = from - 1; i > 0; i -= 1) {
    if (isSign(tokens[i], ')')) depth += 1;
    if (isSign(tokens[i], '(') && (depth -= 1) < 0) return isWord(tokens[i - 1], 'extract', 'trim');
  }
  return false;
}

// Behind one of these, the list of tables is over.
const AFTER_TABLES = ['where', 'group', 'having', 'order', 'limit', 'for', 'union', 'intersect', 'except', 'window', 'returning', 'into'];

/** An account may be named, as src/named.ts does, and for this transaction alone. Nothing else of the connection is asked or set. */
function namesAnAccount(tokens: Token[], at: number): boolean {
  if (!isSign(tokens[at + 1], '(') || tokens[at + 2]?.is !== "'madav.account'" || !isSign(tokens[at + 3], ',')) return false;
  let depth = 0;
  const end = tokens.findIndex((token, i) => {
    if (i <= at) return false;
    if (isSign(token, '(')) depth += 1;
    if (isSign(token, ')')) depth -= 1;
    return depth === 0;
  });
  return isWord(tokens[end - 1], 'true') && isSign(tokens[end - 2], ',');
}

/** What follows an order: it reads this change's own tables and the lines that went, and calls only what is on the list. */
function refusedIn(tokens: Token[], { tables, handed, calls }: GuardWords): string | undefined {
  for (const [i, token] of tokens.entries()) {
    const refused = token.is;
    if (token.kind === 'quoted') return refused;
    if (token.kind !== 'word') continue;
    if (NEVER.includes(token.is) || isWord(token, 'using', 'insert', 'delete')) return refused;
    if (isWord(token, 'do') && !((isWord(tokens[i - 1], 'conflict') || isSign(tokens[i - 1], ')')) && isWord(tokens[i + 1], 'nothing'))) return refused;
    if (isWord(token, 'set_config', 'current_setting') && !namesAnAccount(tokens, i)) return refused;
    if (isWord(token, 'update')) { if (!isWord(tokens[i - 1], 'for')) return refused; continue; }
    if (isWord(token, 'from', 'join')) {
      if (isWord(token, 'from') && namesNoTable(tokens, i)) continue;
      const found = tableIn(tokens.slice(i + 1), [tables, handed]);
      if (found.refused !== undefined) return found.refused;
      // Every other table comes with a "join", which is looked at by itself. Behind a comma one would not be.
      let depth = 0;
      for (const [k, one] of found.rest.entries()) {
        if (isSign(one, '(')) depth += 1;
        if (isSign(one, ')')) depth -= 1;
        if (depth < 0 || (depth === 0 && isWord(one, ...AFTER_TABLES))) break;
        if (depth === 0 && isSign(one, ',')) return found.rest[k + 1]?.is ?? ',';
      }
      continue;
    }
    if (isSign(tokens[i + 1], '(') && !calls.has(token.is) && !tables.has(token.is)) return refused;
  }
  return undefined;
}
