import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { describe, test } from 'node:test';
import { validateInitData } from '../src/auth.js';
import { ApiError } from '../src/errors.js';
import type { TelegramUser } from '../src/types.js';

const BOT_TOKEN = '123456:test-token-for-mizaj';
const MAX_AGE = 86400;

function makeInitData(
  user: Partial<TelegramUser> | null,
  authDate = Math.floor(Date.now() / 1000),
  token = BOT_TOKEN,
): string {
  const params = new URLSearchParams();
  params.set('auth_date', String(authDate));
  params.set('query_id', 'AAH-test-query');
  if (user) {
    params.set(
      'user',
      JSON.stringify({
        id: 123456789,
        first_name: 'علي',
        last_name: 'توجي',
        username: 'ali',
        language_code: 'ar',
        ...user,
      }),
    );
  }

  const dataCheckString = [...params.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([key, value]) => `${key}=${value}`)
    .join('\n');

  const secret = createHmac('sha256', 'WebAppData').update(token).digest();
  const hash = createHmac('sha256', secret).update(dataCheckString).digest('hex');
  params.set('hash', hash);
  return params.toString();
}

describe('validateInitData', () => {
  test('accepts a valid Telegram payload', () => {
    const result = validateInitData(makeInitData({}), BOT_TOKEN, MAX_AGE);
    assert.equal(result.user.id, 123456789);
    assert.equal(result.user.first_name, 'علي');
    assert.equal(result.queryId, 'AAH-test-query');
  });

  test('rejects a tampered payload', () => {
    const initData = makeInitData({});
    const tampered = initData.replace('ali', 'hacker');
    assert.throws(
      () => validateInitData(tampered, BOT_TOKEN, MAX_AGE),
      (error: unknown) => error instanceof ApiError && error.statusCode === 401,
    );
  });

  test('rejects an expired auth_date', () => {
    const old = Math.floor(Date.now() / 1000) - MAX_AGE - 60;
    assert.throws(
      () => validateInitData(makeInitData({}, old), BOT_TOKEN, MAX_AGE),
      (error: unknown) => error instanceof ApiError && error.code === 'unauthorized',
    );
  });

  test('rejects a future auth_date', () => {
    const future = Math.floor(Date.now() / 1000) + 3600;
    assert.throws(
      () => validateInitData(makeInitData({}, future), BOT_TOKEN, MAX_AGE),
      (error: unknown) => error instanceof ApiError && error.statusCode === 401,
    );
  });

  test('rejects a payload without a user', () => {
    assert.throws(
      () => validateInitData(makeInitData(null), BOT_TOKEN, MAX_AGE),
      (error: unknown) => error instanceof ApiError && error.statusCode === 401,
    );
  });

  test('rejects a payload signed with another bot token', () => {
    const initData = makeInitData({}, undefined, '999:other-token');
    assert.throws(
      () => validateInitData(initData, BOT_TOKEN, MAX_AGE),
      (error: unknown) => error instanceof ApiError && error.statusCode === 401,
    );
  });
});
