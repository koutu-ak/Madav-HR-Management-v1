// Takes SQL apart into its statements and words, so that a word inside a text or a comment is never taken for an order.

export interface Token {
  /** A word as PostgreSQL reads it (small letters), a name in quotes, a text or number, or a single sign. */
  kind: 'word' | 'quoted' | 'value' | 'sign';
  is: string;
}

// In this order: what is found first is what it is.
const PIECES: [Token['kind'] | 'nothing', RegExp][] = [
  ['nothing', /\s+|--[^\n]*/y],
  ['value', /e'(?:[^'\\]|\\[^]|'')*(?:'|$)/iy],
  ['value', /'(?:[^']|'')*(?:'|$)/y],
  ['value', /(\$(?:[\p{L}_][\p{L}\p{N}_]*)?\$)[^]*?(?:\1|$(?![^]))/uy],
  ['quoted', /"(?:[^"]|"")*(?:"|$)/y],
  ['word', /[\p{L}_][\p{L}\p{N}_$]*/uy],
  ['value', /\d[\w.]*/y],
  ['sign', /[^]/uy],
];

/** The statements of a text, each as its words. Comments are left out. */
export function statementsOf(sql: string): Token[][] {
  const statements: Token[][] = [[]];
  let depth = 0;
  for (let at = 0; at < sql.length;) {
    if (sql.startsWith('/*', at)) { at = endOfComment(sql, at); continue; }
    for (const [kind, piece] of PIECES) {
      piece.lastIndex = at;
      const found = piece.exec(sql)?.[0];
      if (!found) continue;
      at += found.length;
      if (kind === 'nothing') break;
      if (found === '(') depth += 1;
      if (found === ')') depth -= 1;
      if (found === ';' && depth <= 0) statements.push([]);
      else statements.at(-1)?.push({ kind, is: kind === 'word' ? found.toLowerCase() : kind === 'quoted' ? found.slice(1, -1).replaceAll('""', '"') : found });
      break;
    }
  }
  return statements.filter((statement) => statement.length);
}

/** Comments between these signs can stand inside each other. */
function endOfComment(sql: string, start: number): number {
  let depth = 0;
  for (let at = start; at < sql.length; at += 1) {
    if (sql.startsWith('/*', at)) { depth += 1; at += 1; } else if (sql.startsWith('*/', at)) {
      depth -= 1;
      at += 1;
      if (!depth) return at + 1;
    }
  }
  return sql.length;
}

const isWord = (token: Token | undefined, word: string) => token?.kind === 'word' && token.is === word;

/** Where these words stand one after the other, or -1. */
export function find(tokens: Token[], ...words: string[]): number {
  return tokens.findIndex((_, i) => words.every((word, k) => isWord(tokens[i + k], word)));
}

/** Takes it apart where the sign or word stands, never inside brackets. */
export function split(tokens: Token[], where: string): Token[][] {
  const parts: Token[][] = [[]];
  let depth = 0;
  for (const token of tokens) {
    if (token.kind === 'sign' && token.is === '(') depth += 1;
    if (token.kind === 'sign' && token.is === ')') depth -= 1;
    if (!depth && token.is === where && (token.kind === 'word' || token.kind === 'sign')) parts.push([]);
    else parts.at(-1)?.push(token);
  }
  return parts;
}

/** Reads words from left to right. */
export class Reader {
  rest: Token[];
  constructor(tokens: Token[]) { this.rest = tokens; }
  /** Moves on past these words, where they come next. */
  take(...words: string[]): boolean {
    if (!words.every((word, i) => isWord(this.rest[i], word))) return false;
    this.rest = this.rest.slice(words.length);
    return true;
  }
  /** The name that comes next, of a table or a column. "public." in front of it says nothing new. */
  name(): string {
    const parts: string[] = [];
    do {
      const token = this.rest[0];
      if (token?.kind !== 'word' && token?.kind !== 'quoted') break;
      parts.push(token.is);
      this.rest = this.rest.slice(1);
    } while (this.sign('.'));
    if (parts.length > 1 && parts[0] === 'public') parts.shift();
    return parts.join('.');
  }
  sign(sign: string): boolean {
    if (this.rest[0]?.kind !== 'sign' || this.rest[0].is !== sign) return false;
    this.rest = this.rest.slice(1);
    return true;
  }
}
