// The look of every email, written once: plain text, and the House theme. What an email says comes from packages/shared.
// What email programs can show, and why it is built with tables: docs/reference/emails.md.
import { readFileSync } from 'node:fs';
import { EMAIL_LOGO, language, type EmailContent, type Letter } from '@madav-hr-management-v1/shared';

type Face = 'light' | 'dark';
interface Token { name: string; value: string | Record<Face, string> }
interface Tokens {
  type: { families: Record<string, string>; groups: { styles: { name: string; fontSize: string }[] }[] };
  [group: string]: unknown;
}

const house = new URL('../../../design/house-theme/', import.meta.url);
/** Worked out when it is first needed, and then kept. */
function once<T>(make: () => T): () => T {
  let made: { is: T } | undefined;
  return () => (made ??= { is: make() }).is;
}
const values = once(() => {
  const tokens = JSON.parse(readFileSync(new URL('tokens.json', house), 'utf8')) as Tokens;
  return new Map<string, Token['value']>([
    ...Object.values(tokens).flatMap((group) => (group as { tokens?: Token[] } | null)?.tokens ?? []).map(({ name, value }) => [name, value] as const),
    ...Object.entries(tokens.type.families).map(([name, value]) => [`font-${name}`, value] as const),
    ...tokens.type.groups.flatMap(({ styles }) => styles).map(({ name, fontSize }) => [name, fontSize] as const),
  ]);
});

/** A value of the theme as it stands there. */
function value(name: string, face: Face = 'light'): string {
  const is = values().get(name);
  if (is === undefined) throw new Error(`The House theme has no value "${name}".`);
  return (typeof is === 'string' ? is : is[face]).replace(/\{([\w-]+)\}/g, (_, other: string) => value(other, face));
}

/** Red, green, blue, and how much of what lies behind is covered. */
function partsOf(colour: string): number[] {
  const hex = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(colour);
  if (hex) return [...hex.slice(1).map((part) => Number.parseInt(part, 16)), 1];
  const written = /^rgba?\(([^)]+)\)$/.exec(colour)?.[1]?.split(',').map(Number) ?? [];
  if (written.length < 3 || written.some(Number.isNaN)) throw new Error(`The House theme has a colour that cannot be read here: ${colour}`);
  return [...written.slice(0, 3), written[3] ?? 1];
}

/** A colour of the theme as every email program reads it: six digits, already laid over what is behind it, because some know no colour that lets something through. */
function colour(name: string, face: Face, behind?: string): string {
  const [r = 0, g = 0, b = 0, covers = 1] = partsOf(value(name, face));
  const under = covers < 1 && behind ? partsOf(colour(behind, face)) : [r, g, b];
  return `#${[r, g, b].map((part, i) => Math.round(part * covers + (under[i] ?? 0) * (1 - covers)).toString(16).padStart(2, '0')).join('')}`;
}

/** What has a colour, by its class: which colour of the theme it takes, and for which part of it. */
const painted = {
  ground: { 'background-color': ['canvas'] },
  card: { 'background-color': ['panel'], 'border-color': ['line', 'panel'] },
  ink: { color: ['text'] },
  quiet: { color: ['text-2'] },
  accent: { color: ['accent'] },
  press: { 'background-color': ['panel'], 'border-color': ['line-strong', 'panel'], color: ['text'] },
} satisfies Record<string, Record<string, [string, string?]>>;
type Painted = keyof typeof painted;
const paint = (what: Painted, face: Face, end: string) => Object.entries<[string, string?]>(painted[what]).map(([part, [name, behind]]) => `${part}:${colour(name, face, behind)}${end}`).join('');

const escaped = (text: string) => text.replace(/[&<>"']/g, (sign) => `&#${sign.charCodeAt(0)};`);
const family = (name: string) => value(`font-${name}`).replaceAll('"', "'");
const number = (name: string) => Number.parseFloat(value(name));

/** Its colours in the light face, which every program shows, and their names for the dark one. */
const as = (what: Painted, style: string) => `class="${what}" style="${paint(what, 'light', ';')}${style}"`;
// A word without a break, such as a long name, is broken where the line ends. Otherwise the whole email gets wider than a phone.
const BREAKS = 'overflow-wrap:anywhere;word-break:break-word;';
const reading = () => `${BREAKS}font-family:${family('reading')};font-size:${value('size-text')};line-height:${value('line-height')};font-weight:${value('weight-regular')};`;
const titled = (size: string) => `${BREAKS}font-family:${family('title')};font-size:${value(size)};line-height:${value('line-tight')};font-weight:${value('weight-medium')};`;
const gap = (name: string) => `margin:0 0 ${value(name)};`;
const TABLE = 'role="presentation" cellpadding="0" cellspacing="0" border="0"';

// A program that knows the dark face takes these. "!important", because the light colours stand at each thing itself.
const styles = () => `:root{color-scheme:light dark;supported-color-schemes:light dark;}
@media (prefers-color-scheme: dark){${(Object.keys(painted) as Painted[]).map((what) => `.${what}{${paint(what, 'dark', '!important;')}}`).join('')}}`;

/** The picture that goes beside every email, just as the theme has it. In the email it stands as "cid:" and its name. */
export const emailLogo = once(() => ({ name: EMAIL_LOGO, type: 'image/png', bytes: readFileSync(new URL('logos/wordmark.png', house)) }));
// A PNG says its size in its first bytes. Some programs take the size from the picture itself unless it is written down.
const logoSize = () => {
  const { bytes } = emailLogo();
  const tall = number('icon-large');
  return { tall, wide: Math.round((bytes.readUInt32BE(16) / bytes.readUInt32BE(20)) * tall) };
};

/** An email as it is sent. `foot` stands under every one, and `logo` says what the picture shows. */
export function shapeEmail({ subject, title, lines, code, link }: Letter, { foot, logo }: { foot: string; logo: string }): EmailContent {
  // Only an address of a page may be pressed.
  if (link && !/^https?:\/\//.test(link.address)) throw new Error('The link of an email does not lead to a page.');
  // The subject is read by whoever sees the phone lying there.
  if (code !== undefined && subject.replace(/\s/g, '').includes(code.replace(/\s/g, ''))) throw new Error('The code of an email stands in its subject.');
  const { tall, wide } = logoSize();
  const [, first = '', last = ''] = /^(.*?)(\S*)$/s.exec(title.trim()) ?? [];
  const html = `<!doctype html>
<html lang="${language.code}" dir="${language.direction}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${escaped(oneLine(subject))}</title>
<style>${styles()}</style>
</head>
<body ${as('ground', 'margin:0;padding:0;')}>
<table ${TABLE} width="100%" ${as('ground', 'width:100%;')}><tr><td align="center" style="padding:${value('space-5')} ${value('space-4')};">
<table ${TABLE} width="${number('dialog')}" style="width:100%;max-width:${value('dialog')};table-layout:fixed;">
<tr><td style="padding:0 0 ${value('space-4')};"><img src="cid:${EMAIL_LOGO}" width="${wide}" height="${tall}" alt="${escaped(logo)}" style="display:block;border:0;width:${wide}px;height:${tall}px;"></td></tr>
<tr><td ${as('card', `padding:${value('dialog-padding')};border-width:1px;border-style:solid;border-radius:${value('radius')};`)}>
<h1 ${as('ink', `${gap('space-4')}${titled('size-title-small')}`)}>${escaped(first)}<em ${as('accent', '')}>${escaped(last)}</em></h1>
${lines.map((line) => `<p ${as('ink', `${gap('space-3')}${reading()}`)}>${escaped(line)}</p>`).join('\n')}
${code === undefined ? '' : `<p ${as('ink', `${gap('space-3')}${titled('size-title')}`)}>${escaped(code)}</p>\n`}${link ? `<table ${TABLE}><tr><td ${as('press', `padding:${value('space-2')} ${value('space-4')};border-width:1px;border-style:solid;border-radius:${value('radius')};`)}><a href="${escaped(link.address)}" target="_blank" ${as('ink', `${reading()}font-weight:${value('weight-medium')};text-decoration:none;`)}>${escaped(link.words)}</a></td></tr></table>\n` : ''}</td></tr>
<tr><td ${as('quiet', `padding:${value('space-4')} 0 0;${reading()}font-size:${value('size-small')};`)}>${escaped(foot)}</td></tr>
</table>
</td></tr></table>
</body>
</html>
`;
  const text = `${[title, ...lines, ...(code === undefined ? [] : [code]), ...(link ? [`${link.words}:\n${link.address}`] : []), `-- \n${foot}`].join('\n\n')}\n`;
  return { subject: oneLine(subject), text, html };
}

// A new line in a subject would begin another heading of the email, such as one more address.
const oneLine = (text: string) => text.replace(/[\s\p{Cc}]+/gu, ' ').trim();
