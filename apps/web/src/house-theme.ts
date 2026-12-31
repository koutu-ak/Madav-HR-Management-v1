import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';

type Value = string | { dark: string; light: string };
interface Token { name: string; value: Value }
interface Style { name: string; fontSize: string }
interface Tokens {
  color: { tokens: Token[] };
  type: {
    fonts: { family: string; file: string; weight: string; style: string }[];
    families: Record<string, string>;
    groups: { styles: Style[] }[];
  };
  [group: string]: unknown;
}

const folder = fileURLToPath(new URL('../../../design/house-theme/', import.meta.url));

/**
 * The House theme as the page uses it: each value of tokens.json under its own name, such as var(--canvas).
 * Dark is the theme's default. Until somebody has chosen, who set the computer or phone to light gets the light face.
 * What somebody chooses stands as data-theme on the page's root, as the theme has it, and holds against that setting.
 */
export function themeCss(tokens: Tokens): string {
  const values: Token[] = [
    ...Object.values(tokens).flatMap((group) => (group as { tokens?: Token[] } | null)?.tokens ?? []),
    ...Object.entries(tokens.type.families).map(([name, value]) => ({ name: `font-${name}`, value })),
    ...tokens.type.groups.flatMap((group) => group.styles)
      .filter((style) => style.name.startsWith('size-'))
      .map((style) => ({ name: style.name, value: style.fontSize })),
  ];
  // A value may name another one, as {panel}.
  const line = (name: string, value: string) => `--${name}: ${value.replace(/\{([\w-]+)\}/g, 'var(--$1)')};`;
  const dark = values.map(({ name, value }) => line(name, typeof value === 'string' ? value : value.dark));
  const light = values.flatMap(({ name, value }) => (typeof value === 'string' ? [] : [line(name, value.light)]));
  const fonts = tokens.type.fonts.map((font) => `@font-face { font-family: "${font.family}"; src: url("./${font.file}") format("woff2"); `
    + `font-weight: ${font.weight}; font-style: ${font.style}; font-display: swap; }`);
  return `${fonts.join('\n')}
:root { color-scheme: dark; ${dark.join(' ')} }
:root[data-theme="light"] { color-scheme: light; ${light.join(' ')} }
@media (prefers-color-scheme: light) { :root:not([data-theme="dark"]) { color-scheme: light; ${light.join(' ')} } }
`;
}

/** Lets the page import the theme as "virtual:house-theme.css". It stands beside the theme's fonts, so that they are found. */
export function houseTheme(): Plugin {
  const place = `${folder}house-theme.css`;
  return {
    name: 'madav-house-theme',
    resolveId: (id) => (id === 'virtual:house-theme.css' ? place : undefined),
    load: (id) => (id === place ? themeCss(JSON.parse(fs.readFileSync(`${folder}tokens.json`, 'utf8')) as Tokens) : undefined),
  };
}
