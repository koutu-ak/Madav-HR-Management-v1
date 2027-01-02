import assert from 'node:assert/strict';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { test } from 'node:test';
import { openLock, readLockPeople } from '../src/lock.ts';

const PEOPLE = [{ name: 'Amina', password: 'the-long-password' }, { name: 'Bo', password: 'pass:with:colons 你好' }];
const basic = (name: string, password: string) => ({ authorization: `Basic ${Buffer.from(`${name}:${password}`).toString('base64')}` });

/** Asks the lock by itself, with a clock that the test moves. */
function locked(people = PEOPLE) {
  let now = 0;
  const said: string[] = [];
  const lock = openLock(people, { info: () => undefined, warn: (line) => { said.push(line); }, error: () => undefined }, { free: 3, every: 1000 }, () => now);
  return {
    said,
    later: (by: number) => { now += by; },
    ask(headers: Record<string, string> = {}, url = '/', method = 'GET') {
      const answer = { status: 200, headers: {} as Record<string, string>, text: '' };
      const response = {
        setHeader: (name: string, value: string) => { answer.headers[name] = value; },
        writeHead: (status: number, more: Record<string, string>) => { answer.status = status; Object.assign(answer.headers, more); },
        end: (text?: string) => { answer.text = text ?? ''; },
      };
      const through = lock({ method, url, headers } as unknown as IncomingMessage, response as unknown as ServerResponse);
      assert.equal(through, answer.status === 200);
      return answer;
    },
  };
}

test('no name, a wrong one and a right one. A phone that begins the name with a capital letter is let in', () => {
  const { ask, later } = locked();
  const none = ask();
  assert.deepEqual([none.status, none.headers['www-authenticate'], none.text], [401, 'Basic realm="Madav HR", charset="UTF-8"', 'A name and a password are needed here.']);
  for (const headers of [basic('amina', 'the-long-passwore'), basic('amina', ''), basic('nobody', 'the-long-password'), basic('nobody', ''), basic('', ''), basic('bo', 'the-long-password'), { authorization: 'Bearer x' }, { authorization: 'Basic ?' }]) {
    later(10_000);
    const wrong = ask(headers);
    assert.deepEqual([wrong.status, wrong.text, wrong.headers['set-cookie']], [401, none.text, undefined], 'the same as for no name');
  }
  for (const [name, password] of [['amina', 'the-long-password'], ['AMINA ', 'the-long-password'], ['bo', 'pass:with:colons 你好']] as const) assert.equal(ask(basic(name, password)).status, 200, name);
});

test('only the two doors for machines are open, letter by letter', () => {
  const { ask } = locked();
  for (const url of ['/api/health', '/api/version', '/api/health?x=1']) assert.equal(ask({}, url).status, 200, url);
  for (const url of ['/api/health/records', '/api/healthy', '/api/health/', '/api/version/..', '/API/health', '//api/health', '/x/api/health', '/?/api/health', 'http://a/api/health', '/api/health%3f', '/api/health;x', '/%E0%A4%A']) assert.equal(ask({}, url).status, 401, url);
  for (const method of ['POST', 'PUT', 'DELETE', 'OPTIONS']) assert.equal(ask({}, '/api/health', method).status, 401, method);
});

test('wrong tries are slowed down for all together. The right password is not looked at then either, or trying many at once would find it', () => {
  const { ask, later, said } = locked();
  for (let i = 0; i < 3; i += 1) assert.equal(ask(basic('amina', `wrong ${i}`)).status, 401);
  const slowed = ask(basic('amina', 'the-long-password'));
  assert.deepEqual([slowed.status, slowed.headers['retry-after'], slowed.text], [429, '1', 'There were too many tries. Wait a minute, and try again.']);
  assert.equal(said.length, 1);
  assert.doesNotMatch(said.join(), /amina|password is|wrong \d/i);
  later(999);
  assert.equal(ask(basic('bo', 'x')).status, 429);
  later(1);
  assert.equal(ask(basic('amina', 'wrong')).status, 401, 'one more');
  assert.equal(ask(basic('amina', 'wrong')).status, 429);
  // A day of trying as fast as one can: no more than one each second.
  let looked = 0;
  for (let i = 0; i < 1000; i += 1) { later(100); if (ask(basic('amina', `try ${i}`)).status === 401) looked += 1; }
  assert.ok(looked <= 101, `${looked} in 100 seconds`);
  later(1000);
  assert.equal(ask(basic('amina', 'the-long-password')).status, 200);
});

test('a browser that was let in before is never locked out by somebody who tries. Its mark alone opens nothing', () => {
  const { ask, said } = locked();
  const cookie = ask(basic('amina', 'the-long-password')).headers['set-cookie'] ?? '';
  assert.match(cookie, /^madav-trial-in=[\w-]{43}; Path=\/; Max-Age=2592000; HttpOnly; Secure; SameSite=Lax$/);
  const mark = { cookie: `a=b; ${cookie.split(';')[0]}` };
  for (let i = 0; i < 9; i += 1) ask(basic('amina', `wrong ${i}`));
  assert.ok(said.length);
  assert.equal(ask(basic('amina', 'the-long-password')).status, 429);
  const again = ask({ ...basic('Amina', 'the-long-password'), ...mark });
  assert.deepEqual([again.status, again.headers['set-cookie']], [200, undefined]);
  assert.equal(ask(mark).status, 401);
  assert.equal(ask({ ...basic('amina', 'wrong'), ...mark }).status, 401);
  assert.equal(ask({ ...basic('bo', PEOPLE[1]?.password ?? ''), ...mark }).status, 429, 'it is the mark of one person');
  // With another password the mark of before is worth nothing.
  const changed = locked([{ name: 'amina', password: 'another-long-one' }]);
  for (let i = 0; i < 3; i += 1) changed.ask(basic('amina', 'x'));
  assert.equal(changed.ask({ ...basic('amina', 'another-long-one'), ...mark }).status, 429);
});

test('nobody is named: nobody gets in, with whatever', () => {
  for (const headers of [{}, basic('', ''), basic('amina', 'the-long-password'), basic('amina', '')]) assert.equal(locked([]).ask(headers).status, 401);
});

test('names and passwords are read as the owner types them, and a strange form is refused', () => {
  assert.deepEqual(readLockPeople(' Amina : the-long-password , Bo Example:pass:with:colons,\nChen: a third long one '), [
    { name: 'Amina', password: 'the-long-password' }, { name: 'Bo Example', password: 'pass:with:colons' }, { name: 'Chen', password: 'a third long one' },
  ]);
  assert.deepEqual(readLockPeople(' '), []);
  for (const wrong of ['amina', 'amina: short', 'amina the-long-password', ': the-long-password', 'amina: the-long-password, AMINA: another-long-one', 'amina: the-long,password-here']) assert.equal(readLockPeople(wrong), undefined, wrong);
});
