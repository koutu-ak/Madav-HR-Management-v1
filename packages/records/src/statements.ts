// Takes SQL apart into its statements and words, so that a word inside a text or a comment is never taken for an order.

export interface Token {
  /** A word as PostgreSQL reads it (small letters), a name in quotes, a text or number, or a single sign. */
  kind: 'word' | 'quoted' | 'value' | 'sign';
  is: string;
}

// In this order: what is found first is what it is. As PostgreSQL reads it: every sign beyond ASCII belongs to a word.
const PIECES: [Token['kind'] | 'nothing', RegExp][] = [
  ['nothing', /[ \t\n]+|--[^\n]*/y],
  ['value', /e'(?:[^'\\]|\\[^]|'')*(?:'|$)/iy],
  ['value', /'(?:[^']|'')*(?:'|$)/y],
  ['value', /(\$(?:[a-z_\u0080-\uffff][\w\u0080-\uffff]*)?\$)[^]*?(?:\1|$)/iy],
  ['quoted', /"(?:[^"]|"")*(?:"|$)/y],
  ['word', /[a-z_\u0080-\uffff][\w$\u0080-\uffff]*/iy],
  ['value', /\d[\w.]*/y],
  ['sign', /[^]/y],
];

/** PostgreSQL ends a line, and with it a comment, at signs nobody sees. A text that holds one could be read another way here than there. */
export function hiddenSign(sql: string): string | undefined {
  const found = /[\u0000-\u0008\u000b-\u001f\u007f]/.exec(sql);
  return found ? `line ${sql.slice(0, found.index).split('\n').length}` : undefined;
}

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
      else statements.at(-1)?.push({ kind, is: kind === 'word' ? found.replace(/[A-Z]/g, (letter) => letter.toLowerCase()) : kind === 'quoted' ? found.slice(1, -1).replaceAll('""', '"') : found });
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

/** Reads a statement from left to right. */
export class Reader {
  rest: Token[];
  constructor(tokens: Token[]) { this.rest = tokens; }
  get ended(): boolean { return !this.rest.length; }
  /** Moves on past these words, where they come next. */
  take(...words: string[]): boolean {
    if (!words.every((word, i) => isWord(this.rest[i], word))) return false;
    this.rest = this.rest.slice(words.length);
    return true;
  }
  sign(sign: string): boolean {
    if (this.rest[0]?.kind !== 'sign' || this.rest[0].is !== sign) return false;
    this.rest = this.rest.slice(1);
    return true;
  }
  /** One text or number. */
  value(): boolean {
    if (this.rest[0]?.kind !== 'value') return false;
    this.rest = this.rest.slice(1);
    return true;
  }
  /** One plain name, or undefined. A name with other signs in it is not plain, and is not known here. */
  column(): string | undefined {
    const token = this.rest[0];
    if ((token?.kind !== 'word' && token?.kind !== 'quoted') || !/^[a-z_][a-z0-9_]*$/.test(token.is)) return undefined;
    if (token.kind === 'word' && ['concurrently', 'constraint', 'if', 'only'].includes(token.is)) return undefined;   // orders, not names
    this.rest = this.rest.slice(1);
    return token.is;
  }
  /** The name of a table. "public." in front of it says nothing new. */
  table(): string | undefined {
    if (isWord(this.rest[0], 'public') && this.rest[1]?.kind === 'sign' && this.rest[1].is === '.') this.rest = this.rest.slice(2);
    return this.column();
  }
  /** What stands between a pair of brackets, or undefined. */
  brackets(): Token[] | undefined {
    if (this.rest[0]?.kind !== 'sign' || this.rest[0].is !== '(') return undefined;
    let depth = 0;
    const end = this.rest.findIndex((token) => {
      if (token.kind === 'sign' && token.is === '(') depth += 1;
      if (token.kind === 'sign' && token.is === ')') depth -= 1;
      return depth === 0;
    });
    if (end < 0) return undefined;
    const inside = this.rest.slice(1, end);
    this.rest = this.rest.slice(end + 1);
    return inside;
  }
}
