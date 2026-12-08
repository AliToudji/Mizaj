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

    await app.db.query(
      `insert into business_images (business_id, url, license, attribution, caption, is_cover)
       values ($1, $2, 'CC BY-SA 4.0', 'Wikimedia Commons', 'صورة توضيحية', true)`,
      [businessId, 'https://example.com/cover.jpg'],
    );
    const detail = await app.inject({ method: 'GET', url: `/api/businesses/${businessId}` });
    assert.equal(detail.statusCode, 200);
    assert.equal(detail.json().data.business.coverImageUrl, 'https://example.com/cover.jpg');
    assert.equal(detail.json().data.images.length, 1);
    assert.equal(detail.json().data.images[0].isCover, true);

    const withCover = await app.inject({
      method: 'GET',
      url: '/api/businesses?kind=store&q=الاختبار',
    });
    assert.equal(withCover.statusCode, 200);
    assert.equal(
      withCover.json().data.items[0].coverImageUrl,
      'https://example.com/cover.jpg',
    );
  });

  test('creates a pending suggestion', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/api/businesses/suggestions',
      headers: auth(),
      payload: {
        kind: 'place',
        name: 'اقتراح اختبار',
        category: 'مقاهي',
        city: 'أدرار',
        contacts: { phone: '0490000000' },
      },
    });
    assert.equal(response.statusCode, 201);
    assert.equal(response.json().data.business.status, 'pending');
  });

  test('returns search suggestions', async () => {
    const response = await app.inject({ method: 'GET', url: '/api/suggest?q=الاختبار' });
    assert.equal(response.statusCode, 200);
    const body = response.json();
    assert.ok(body.data.businesses.length >= 1);
    assert.ok(Array.isArray(body.data.categories));
    assert.ok(Array.isArray(body.data.cities));
  });

  test('keeps pending suggestions out of public search', async () => {
    const search = await app.inject({ method: 'GET', url: '/api/search?q=اقتراح' });
    assert.equal(search.statusCode, 200);
    assert.equal(search.json().data.businesses.length, 0);

    const list = await app.inject({ method: 'GET', url: '/api/businesses?q=اقتراح' });
    assert.equal(list.statusCode, 200);
    assert.equal(list.json().data.total, 0);
  });

  test('lets an admin approve and reject suggestions', async () => {
    await app.db.query(`update users set role = 'admin' where id = $1`, [userId]);

    const pending = await app.inject({
      method: 'GET',
      url: '/api/admin/businesses/pending',
      headers: auth(),
    });
    assert.equal(pending.statusCode, 200);
    const pendingItems = pending.json().data.items;
    assert.equal(pendingItems.length, 1);
    const suggestionId = pendingItems[0].id;

    const approve = await app.inject({
      method: 'POST',
      url: `/api/admin/businesses/${suggestionId}/approve`,
      headers: auth(),
    });
    assert.equal(approve.statusCode, 200);
    assert.equal(approve.json().data.business.status, 'published');

    const publicDetail = await app.inject({
      method: 'GET',
      url: `/api/businesses/${suggestionId}`,
    });
    assert.equal(publicDetail.statusCode, 200);

    const second = await app.inject({
      method: 'POST',
      url: '/api/businesses/suggestions',
      headers: auth(),
      payload: {
        kind: 'service',
        name: 'اقتراح مرفوض',
        category: 'خدمات',
        city: 'أدرار',
        contacts: { phone: '0490000001' },
      },
    });
    assert.equal(second.statusCode, 201);

    const reject = await app.inject({
      method: 'POST',
      url: `/api/admin/businesses/${second.json().data.business.id}/reject`,
      headers: auth(),
    });
    assert.equal(reject.statusCode, 200);
    assert.equal(reject.json().data.hidden, true);

    const rejected = await app.inject({
      method: 'GET',
      url: `/api/businesses/${second.json().data.business.id}`,
    });
    assert.equal(rejected.statusCode, 404);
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
    assert.deepEqual(body.data.distribution, [{ rating: 4, count: 1 }]);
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

  test('sorts by rating, reviews, newest, and name', async () => {
    const created = await app.inject({
      method: 'POST',
      url: '/api/businesses',
      headers: auth(),
      payload: {
        kind: 'store',
        name: 'ألف ماركت',
        category: 'مواد غذائية',
        city: 'طرابلس',
        contacts: { phone: '0910000002' },
      },
    });
    assert.equal(created.statusCode, 201);
    const newestId = created.json().data.business.id;

    const byRating = await app.inject({
      method: 'GET',
      url: '/api/businesses?kind=store&sort=rating&limit=10',
    });
    assert.equal(byRating.statusCode, 200);
    assert.equal(byRating.json().data.items[0].id, businessId);

    const byReviews = await app.inject({
      method: 'GET',
      url: '/api/businesses?kind=store&sort=reviews&limit=10',
    });
    assert.equal(byReviews.statusCode, 200);
    assert.equal(byReviews.json().data.items[0].id, businessId);

    const byNewest = await app.inject({
      method: 'GET',
      url: '/api/businesses?kind=store&sort=newest&limit=10',
    });
    assert.equal(byNewest.statusCode, 200);
    assert.equal(byNewest.json().data.items[0].id, newestId);

    const byName = await app.inject({
      method: 'GET',
      url: '/api/businesses?kind=store&sort=name&limit=10',
    });
    assert.equal(byName.statusCode, 200);
    assert.equal(byName.json().data.items[0].id, newestId);
  });

  test('returns catalog metadata', async () => {
    const response = await app.inject({ method: 'GET', url: '/api/meta' });
    assert.equal(response.statusCode, 200);
    const body = response.json();
    assert.ok(body.data.categories.some((item: { category: string }) => item.category === 'إلكترونيات'));
    assert.ok(body.data.cities.some((item: { city: string }) => item.city === 'طرابلس'));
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
