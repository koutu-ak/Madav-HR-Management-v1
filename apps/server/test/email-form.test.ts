import assert from 'node:assert/strict';
import { test } from 'node:test';
import { letters } from '@madav-hr-management-v1/shared';
import { emailLogo, shapeEmail } from '../src/email-form.ts';

const around = { foot: 'Madav HR sends this by itself.', logo: 'Madav HR' };
const letter = { subject: 'Your code', title: 'Here it is.', lines: ['Amina & <b>Bo</b> "Example"', 'It holds for ten minutes.'], code: '482 913', link: { words: 'Sign in', address: 'https://example.com/in?a=1&b="2"' } };
const whole = shapeEmail(letter, around);

/** The colours of a class: in the light face from the thing itself, in the dark one from the styles. */
function coloursOf(what: string, face: 'light' | 'dark'): Record<string, string> {
  const css = face === 'dark' ? new RegExp(`\\.${what}\\{([^}]*)\\}`).exec(whole.html)?.[1] : new RegExp(`class="${what}" style="([^"]*)"`).exec(whole.html)?.[1];
  return Object.fromEntries((css ?? assert.fail(what)).replaceAll('!important', '').split(';').filter(Boolean).map((one) => one.split(':') as [string, string]));
}
const light = (colour = '') => { const [r = 0, g = 0, b = 0] = [1, 3, 5].map((i) => { const part = Number.parseInt(colour.slice(i, i + 2), 16) / 255; return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a?: string, b?: string) => { const [one, two] = [light(a), light(b)]; return (Math.max(one, two) + 0.05) / (Math.min(one, two) + 0.05); };

test('the plain text says everything the email says, with the code and the address of the link', () => {
  assert.equal(whole.text, 'Here it is.\n\nAmina & <b>Bo</b> "Example"\n\nIt holds for ten minutes.\n\n482 913\n\nSign in:\nhttps://example.com/in?a=1&b="2"\n\n-- \nMadav HR sends this by itself.\n');
});

test('what somebody typed never becomes a part of the page or of the head of the email', () => {
  assert.doesNotMatch(whole.html, /<b>/);
  assert.match(whole.html, /Amina &#38; &#60;b&#62;Bo/);
  assert.match(whole.html, /href="https:\/\/example\.com\/in\?a=1&#38;b=&#34;2&#34;"/);
  assert.equal(shapeEmail({ ...letter, subject: ' A name\r\nBcc: everybody@example.com ' }, around).subject, 'A name Bcc: everybody@example.com');
  assert.throws(() => shapeEmail({ ...letter, link: { words: 'x', address: 'javascript:alert(1)' } }, around), /does not lead to a page/);
});

test('a code never stands in the subject, and every place for words breaks a long one', () => {
  for (const subject of ['Your code: 482 913', 'Your code: 482913']) assert.throws(() => shapeEmail({ ...letter, subject }, around), /stands in its subject/);
  // Each thing that says which font it has holds words.
  const styles = [...whole.html.matchAll(/style="([^"]*font-family[^"]*)"/g)].map(([, style = '']) => style);
  assert.equal(styles.length, 6);   // the title, two lines, the code, the link, and what stands under every email
  for (const style of styles) assert.match(style, /overflow-wrap:anywhere;word-break:break-word/);
});

test('it is made of what email programs know: tables, six-digit colours at each thing, nothing from outside, and small enough not to be cut', () => {
  for (const { html } of [whole, shapeEmail(letters.test(new Date()), around)]) {
    assert.doesNotMatch(html, /var\(|rgba?\(|display:\s*(flex|grid)|<script|<link|url\(|src="(?!cid:)/);
    assert.ok(Buffer.byteLength(html) < 20_000);
    for (const [, colour = ''] of html.matchAll(/(?:color):([^;!]+)/g)) assert.match(colour, /^(#[0-9a-f]{6}|light dark)$/);
    assert.ok(!/style="[^"]*"[^ >]/.test(html), 'no quote of a font ends a style too early');
  }
  assert.match(whole.html, /font-family:'Madav Display', Georgia/);
});

test('every word can be read in the light face and in the dark one, and the title has its last word in the accent', () => {
  for (const face of ['light', 'dark'] as const) {
    const [card, ground, press] = [coloursOf('card', face), coloursOf('ground', face), coloursOf('press', face)];
    for (const [word, behind] of [[coloursOf('ink', face), card], [coloursOf('ink', face), press], [coloursOf('quiet', face), ground]]) assert.ok(contrast(word?.color, behind?.['background-color']) >= 4.5, face);
  }
  assert.notEqual(coloursOf('ground', 'light')['background-color'], coloursOf('ground', 'dark')['background-color']);
  assert.match(whole.html, /Here it <em class="accent"[^>]*>is\.<\/em>/);
});

test('the logo is the file of the theme, in its own proportions', () => {
  const [, width, height] = /<img src="cid:madav-logo" width="(\d+)" height="(\d+)" alt="Madav HR"/.exec(whole.html) ?? [];
  assert.ok(Math.abs(Number(width) / Number(height) - 618 / 109) < 0.05);
  assert.deepEqual([emailLogo().bytes.length, emailLogo().name], [10815, 'madav-logo']);
});
