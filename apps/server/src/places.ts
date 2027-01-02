// From which place somebody asks, and how many questions of one place are slowed down: docs/reference/setting-up.md, "Many from one place".
import { isIP } from 'node:net';
import type { FastifyRequest } from 'fastify';

/** The first half of a newer address, which is that of one line. Whoever has the line can make up the second half. */
function lineOf(address: string): string {
  const [front = '', back] = address.split('::');
  const before = front ? front.split(':') : [];
  const behind = back ? back.split(':') : [];
  const whole = back === undefined ? before : [...before, ...Array<string>(Math.max(0, 8 - before.length - behind.length)).fill('0'), ...behind];
  return `${whole.slice(0, 4).map((part) => Number.parseInt(part, 16).toString(16)).join(':')}::`;
}

/**
 * The place a question comes from. `frontDoors`: so many doors of ours or of the hosting service stand before the app, and each writes down behind the others whom it has seen.
 * So only that many, counted from the end, are true. What stands before them anybody can make up, and it is not looked at.
 */
export function placeOf({ headers, socket }: Pick<FastifyRequest, 'headers'> & { socket: { remoteAddress?: string } }, frontDoors: number): string {
  const seen = frontDoors ? [headers['x-forwarded-for'] ?? []].flat().join(',').split(',').at(-frontDoors)?.trim() ?? '' : '';
  const address = (isIP(seen) ? seen : socket.remoteAddress ?? '').replace(/^::ffff:(?=\d+\.)/i, '');
  return isIP(address) === 6 ? lineOf(address) : address;
}

/** So many of one place at once, and then one more after each pause, in milliseconds. */
export interface Pace { atOnce: number; every: number }
/** So many places are remembered. Nothing of it is ever written down. */
const MOST = 10_000;

/** Counts for each place by itself, so that nobody holds up another one. Gives back 0, or after how many milliseconds the next one is taken. */
export function slowDown({ atOnce, every }: Pace, now = Date.now): (place: string) => number {
  /** When all that was taken is worked off again. */
  const full = new Map<string, number>();
  return (place) => {
    const time = now();
    const until = Math.max(full.get(place) ?? 0, time);
    const waits = until - time - (atOnce - 1) * every;
    if (waits > 0) return waits;
    full.delete(place);
    full.set(place, until + every);
    for (const oldest of full.keys()) { if (full.size <= MOST) break; full.delete(oldest); }
    return 0;
  };
}
