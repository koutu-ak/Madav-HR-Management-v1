// Reads apps/server/render.yaml, for the tests. Of YAML it knows what stands there, lists, names and plain values, and stops at everything else.
import fs from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

export type Value = string | Value[] | { [name: string]: Value };

export function readYaml(text: string): Value {
  const lines = text.split('\n').map((line) => line.replace(/(^|\s+)#.*$/, '')).filter((line) => line.trim())
    .map((line) => ({ depth: line.search(/\S/), words: line.trim() }));
  let at = 0;
  const plain = (words: string): Value => (words === '[]' ? [] : /^"[^"\\]*"$/.test(words) ? words.slice(1, -1) : /^[^"'[{&*!|>%@`]/.test(words) ? words : stop(words));
  const stop = (words: string): never => { throw new Error(`This reader does not know "${words}".`); };
  const block = (depth: number): Value => {
    const list: Value[] = [];
    const names: { [name: string]: Value } = {};
    const isList = lines[at]?.words.startsWith('- ');
    for (let line = lines[at]; line && line.depth === depth && line.words.startsWith('- ') === isList; line = lines[at]) {
      if (isList) {
        // What stands behind the dash is the first line of a block of its own.
        line.words = line.words.slice(2).trim();
        line.depth += 2;
        list.push(block(line.depth));
        continue;
      }
      const [, name = '', value = ''] = /^([A-Za-z]+):(?:\s+(.*))?$/.exec(line.words) ?? stop(line.words);
      if (Object.hasOwn(names, name)) stop(`${name}, twice`);
      at += 1;
      names[name] = value ? plain(value) : (lines[at]?.depth ?? 0) > depth ? block(lines[at]?.depth ?? 0) : stop(line.words);
    }
    return isList ? list : names;
  };
  const whole = block(0);
  if (at < lines.length) stop(lines[at]?.words ?? '');
  return whole;
}

export interface Program {
  type: string; name: string; runtime: string; plan: string; region: string; branch: string; autoDeployTrigger: string; buildCommand: string; startCommand: string; healthCheckPath: string;
  envVars: { key: string; value?: string; sync?: string; generateValue?: string; fromDatabase?: { name: string; property: string } }[];
}
export interface Kept { name: string; plan: string; region: string; postgresMajorVersion: string; diskSizeGB: string; storageAutoscalingEnabled: string; ipAllowList: string[] }

export const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
export const renderText = () => fs.readFile(fileURLToPath(new URL('../render.yaml', import.meta.url)), 'utf8');
export const readRender = async () => readYaml(await renderText()) as unknown as { services: Program[]; databases: Kept[] };
