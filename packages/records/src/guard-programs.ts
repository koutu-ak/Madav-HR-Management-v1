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
const isName = (token: Token | undefined): token is Token => token?.kind === 'word' && /^[a-z_][a-z0-9_]*$/.test(token.is);

/** `statements`: the program, taken apart where a semicolon stands. */
export function isGuardProgram(statements: Token[][], words: GuardWords): boolean {
  let declares = false;
  for (const statement of statements) {
    let rest = statement;
    if (isWord(rest[0], 'declare')) { declares = true; rest = rest.slice(1); }
    if (declares && !isWord(rest[0], 'begin')) {
      // A name, its type, and perhaps what it begins with.
      const [type = [], ...value] = split(rest, '=');
      if (!isName(type[0]) || type.length < 2 || !type.slice(1).every((token) => isName(token) || isSign(token, '.') || isSign(token, ':')) || value.length > 1 || !isRight(value.flat(), words)) return false;
      continue;
    }
    // What stands before an order: the beginning, a condition, and what is done otherwise.
    for (;;) {
      if (isWord(rest[0], 'begin')) { declares = false; rest = rest.slice(1); } else if (isWord(rest[0], 'else')) rest = rest.slice(1);
      else if (isWord(rest[0], 'if', 'elsif')) {
        const then = endOfCondition(rest);
        if (then < 0 || !isRight(rest.slice(1, then), words)) return false;
        rest = rest.slice(then + 1);
      } else break;
    }
    if (!isOrder(rest, words)) return false;
  }
  return true;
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

function isOrder(order: Token[], words: GuardWords): boolean {
  const [first, second, third] = order;
  if (isWord(first, 'end')) return order.length === 1 || (order.length === 2 && isWord(second, 'if'));
  if (isWord(first, 'return', 'select')) return isRight(order.slice(1), words);
  if (isWord(first, 'raise')) return isWord(second, 'exception') && third?.kind === 'value' && isRight(order.slice(3).filter((token) => !isWord(token, 'using')), words);
  if (isWord(first, 'insert') && isWord(second, 'into')) return writes(order.slice(2), words);
  if (isWord(first, 'delete') && isWord(second, 'from')) return writes(order.slice(2), words);
  if (isWord(first, 'update')) return writes(order.slice(1), words);
  // "name := …" or "new.name := …"
  const at = order.findIndex((token) => isSign(token, ':'));
  return (at === 1 || (at === 3 && isSign(second, '.'))) && isName(first) && isSign(order[at + 1], '=') && isRight(order.slice(at + 2), words);
}

function writes(order: Token[], words: GuardWords): boolean {
  const rest = afterSchema(order);
  return words.tables.has(rest[0]?.is ?? '') && rest[0]?.kind === 'word' && isRight(rest.slice(1), words);
}
const afterSchema = (tokens: Token[]) => (isWord(tokens[0], 'public') && isSign(tokens[1], '.') ? tokens.slice(2) : tokens);

/** What follows an order: it reads this change's own tables and the lines that went, and calls only what is on the list. */
function isRight(tokens: Token[], { tables, handed, calls }: GuardWords): boolean {
  return tokens.every((token, i) => {
    if (token.kind === 'quoted') return false;
    if (token.kind !== 'word') return true;
    if (NEVER.includes(token.is) || isWord(token, 'using')) return false;
    if (isWord(token, 'insert', 'delete')) return false;
    if (isWord(token, 'do')) return isWord(tokens[i - 1], 'conflict') || isSign(tokens[i - 1], ')') ? isWord(tokens[i + 1], 'nothing') : false;
    if (isWord(token, 'update')) return isWord(tokens[i - 1], 'for');
    if (isWord(token, 'from', 'join')) {
      // "extract(epoch from new.at)" reads a line that is there already.
      if (isWord(tokens[i + 1], 'new', 'old') && isSign(tokens[i + 2], '.')) return true;
      const [table, ...more] = afterSchema(tokens.slice(i + 1));
      if (table?.kind !== 'word' || !(tables.has(table.is) || handed.has(table.is))) return false;
      // A second table behind a comma would not be looked at.
      return !isSign(more[isName(more[0]) ? 1 : 0], ',');
    }
    return !isSign(tokens[i + 1], '(') || calls.has(token.is) || tables.has(token.is);
  });
}
