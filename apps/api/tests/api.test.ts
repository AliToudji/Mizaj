import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { after, before, describe, test } from 'node:test';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const botToken = '123456:test-token-for-mizaj';
const jwtSecret = 'test-secret-'.repeat(8);

function makeInitData(userId = 555000111): string {
  const params = new URLSearchParams();
  params.set('auth_date', String(Math.floor(Date.now() / 1000)));
  params.set('query_id', 'AAH-api-test');
  params.set(
    'user',
    JSON.stringify({
      id: userId,
      first_name: 'مستخدم',
      last_name: 'اختبار',
      username: 'mizaj_tester',
      language_code: 'ar',
      photo_url: 'https://example.com/avatar.jpg',
    }),
  );

  const dataCheckString = [...params.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([key, value]) => `${key}=${value}`)
    .join('\n');
  const secret = createHmac('sha256', 'WebAppData').update(botToken).digest();
  const hash = createHmac('sha256', secret).update(dataCheckString).digest('hex');
  params.set('hash', hash);
  return params.toString();
}

describe('Mizaj API', { skip: !testDatabaseUrl }, () => {
  let app: FastifyInstance;
  let token = '';
  let userId = '';
  let businessId = '';

  before(async () => {
    app = await buildApp(
      loadConfig({
        nodeEnv: 'test',
        databaseUrl: testDatabaseUrl,
        telegramBotToken: botToken,
        jwtSecret,
        corsOrigins: ['http://localhost:5173'],
      }),
    );
    await app.db.query(
      'truncate table reports, favorites, reviews, businesses, users restart identity cascade',
    );
  });

  after(async () => {
    if (app) await app.close();
  });

  const auth = () => ({ authorization: `Bearer ${token}` });

  test('rejects unauthenticated writes', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/api/businesses',
      payload: {
        kind: 'store',
        name: 'متجر بلا حساب',
        category: 'إلكترونيات',
        city: 'طرابلس',
        contacts: { phone: '0910000000' },
      },
    });
    assert.equal(response.statusCode, 401);
  });

  test('registers a user from initData', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/api/auth/telegram',
      payload: { initData: makeInitData() },
    });
    assert.equal(response.statusCode, 200);
    const body = response.json();
    assert.equal(body.ok, true);
    assert.ok(body.data.token);
    assert.equal(body.data.user.firstName, 'مستخدم');
    assert.equal(body.data.user.photoUrl, 'https://example.com/avatar.jpg');
    token = body.data.token;
    userId = body.data.user.id;
  });

  test('returns the current user', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/api/me',
      headers: auth(),
    });
    assert.equal(response.statusCode, 200);
    const body = response.json();
    assert.equal(body.data.user.id, userId);
    assert.equal(body.data.user.username, 'mizaj_tester');
  });

  test('creates a business and lists it', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/api/businesses',
      headers: auth(),
      payload: {
        kind: 'store',
        name: 'متجر الاختبار',
        category: 'إلكترونيات',
        description: 'متجر لاختبار الواجهة والـ API.',
        city: 'طرابلس',
        address: 'شارع الاختبار',
        contacts: { phone: '0910000000', website: 'https://example.com' },
        openingHours: '9:00 — 18:00',
      },
    });
    assert.equal(response.statusCode, 201);
    const body = response.json();
    businessId = body.data.business.id;
    assert.equal(body.data.business.name, 'متجر الاختبار');
    assert.equal(body.data.business.rating, 0);

    const list = await app.inject({ method: 'GET', url: '/api/businesses?kind=store' });
    assert.equal(list.statusCode, 200);
    const listBody = list.json();
    assert.ok(listBody.data.items.some((item: { id: string }) => item.id === businessId));
  });

  test('rejects a business without contacts', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/api/businesses',
      headers: auth(),
      payload: {
        kind: 'place',
        name: 'مكان بلا تواصل',
        category: 'مقاهي',
        city: 'طرابلس',
        contacts: {},
      },
    });
    assert.equal(response.statusCode, 400);
  });

  test('adds a review and updates the aggregate rating', async () => {
    const response = await app.inject({
      method: 'POST',
      url: `/api/businesses/${businessId}/reviews`,
      headers: auth(),
      payload: { rating: 5, body: 'تجربة ممتازة' },
    });
    assert.equal(response.statusCode, 201);

    const detail = await app.inject({ method: 'GET', url: `/api/businesses/${businessId}` });
    assert.equal(detail.statusCode, 200);
    const body = detail.json();
    assert.equal(body.data.business.reviewCount, 1);
    assert.equal(body.data.business.rating, 5);
    assert.equal(body.data.reviews.length, 1);
    assert.equal(body.data.reviews[0].user.firstName, 'مستخدم');
  });

  test('updates an existing review instead of duplicating it', async () => {
    const response = await app.inject({
      method: 'POST',
      url: `/api/businesses/${businessId}/reviews`,
      headers: auth(),
      payload: { rating: 4, body: 'تعديل المراجعة' },
    });
    assert.equal(response.statusCode, 201);

    const detail = await app.inject({
      method: 'GET',
      url: `/api/businesses/${businessId}`,
      headers: auth(),
    });
    const body = detail.json();
    assert.equal(body.data.reviews.length, 1);
    assert.equal(body.data.business.rating, 4);
    assert.equal(body.data.myReview.rating, 4);
  });

  test('rejects an invalid rating', async () => {
    const response = await app.inject({
      method: 'POST',
      url: `/api/businesses/${businessId}/reviews`,
      headers: auth(),
      payload: { rating: 9 },
    });
    assert.equal(response.statusCode, 400);
  });

  test('toggles a favorite', async () => {
    const first = await app.inject({
      method: 'POST',
      url: `/api/businesses/${businessId}/favorite`,
      headers: auth(),
    });
    assert.equal(first.statusCode, 200);
    assert.equal(first.json().data.favorite, true);

    const favorites = await app.inject({ method: 'GET', url: '/api/favorites', headers: auth() });
    assert.equal(favorites.statusCode, 200);
    assert.equal(favorites.json().data.items.length, 1);

    const second = await app.inject({
      method: 'POST',
      url: `/api/businesses/${businessId}/favorite`,
      headers: auth(),
    });
    assert.equal(second.json().data.favorite, false);
  });

  test('lists people and searches', async () => {
    const people = await app.inject({ method: 'GET', url: '/api/people?q=مستخدم' });
    assert.equal(people.statusCode, 200);
    assert.ok(people.json().data.items.length >= 1);

    const search = await app.inject({ method: 'GET', url: '/api/search?q=الاختبار' });
    assert.equal(search.statusCode, 200);
    assert.ok(search.json().data.businesses.length >= 1);
  });

  test('returns home data', async () => {
    const response = await app.inject({ method: 'GET', url: '/api/home' });
    assert.equal(response.statusCode, 200);
    const body = response.json();
    assert.ok(body.data.latest.length >= 1);
    assert.ok(body.data.stats.businesses >= 1);
  });

  test('health endpoint reports the database', async () => {
    const response = await app.inject({ method: 'GET', url: '/health' });
    assert.equal(response.statusCode, 200);
    assert.equal(response.json().data.db, 'up');
  });
});
