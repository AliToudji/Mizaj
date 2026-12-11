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
      `insert into business_images (business_id, url, license, attribution, caption, match_type, is_cover)
       values ($1, $2, 'CC BY-SA 4.0', 'Wikimedia Commons', 'صورة توضيحية', 'exact', true)`,
      [businessId, 'https://example.com/cover.jpg'],
    );
    const detail = await app.inject({ method: 'GET', url: `/api/businesses/${businessId}` });
    assert.equal(detail.statusCode, 200);
    assert.equal(detail.json().data.business.coverImageUrl, 'https://example.com/cover.jpg');
    assert.equal(detail.json().data.images.length, 1);
    assert.equal(detail.json().data.images[0].isCover, true);
    assert.equal(detail.json().data.images[0].matchType, 'exact');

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

  // --- geo + engagement -----------------------------------------------------

  const CENTER = { lat: 27.8743, lng: -0.2939 };
  let centerId = '';
  let nearId = '';
  let farId = '';

  async function createGeoBusiness(
    name: string,
    latitude: number,
    longitude: number,
    kind: 'store' | 'place' | 'service' = 'place',
  ): Promise<string> {
    const response = await app.inject({
      method: 'POST',
      url: '/api/businesses',
      headers: auth(),
      payload: {
        kind,
        name,
        category: 'مقاهي',
        city: 'أدرار',
        contacts: { phone: '0490000009' },
        latitude,
        longitude,
      },
    });
    assert.equal(response.statusCode, 201);
    return response.json().data.business.id;
  }

  test('creates a business with coordinates', async () => {
    centerId = await createGeoBusiness('مقهى المركز', CENTER.lat, CENTER.lng);
    nearId = await createGeoBusiness('مقهى قريب', 27.88, -0.2939);
    farId = await createGeoBusiness('مقهى بعيد', 28.1, -0.2939);

    const detail = await app.inject({ method: 'GET', url: `/api/businesses/${centerId}` });
    assert.equal(detail.statusCode, 200);
    assert.equal(detail.json().data.business.latitude, CENTER.lat);
    assert.equal(detail.json().data.business.longitude, CENTER.lng);
  });

  test('rejects coordinates out of range or unpaired', async () => {
    const base = {
      kind: 'place',
      name: 'مكان بإحداثيات خاطئة',
      category: 'مقاهي',
      city: 'أدرار',
      contacts: { phone: '0490000008' },
    };

    const outOfRange = await app.inject({
      method: 'POST',
      url: '/api/businesses',
      headers: auth(),
      payload: { ...base, latitude: 91, longitude: -0.29 },
    });
    assert.equal(outOfRange.statusCode, 400);
    assert.equal(outOfRange.json().error.code, 'validation_error');

    const unpaired = await app.inject({
      method: 'POST',
      url: '/api/businesses',
      headers: auth(),
      payload: { ...base, latitude: 27.8 },
    });
    assert.equal(unpaired.statusCode, 400);
    assert.equal(unpaired.json().error.code, 'validation_error');

    const patch = await app.inject({
      method: 'PATCH',
      url: `/api/businesses/${centerId}`,
      headers: auth(),
      payload: { longitude: -0.29 },
    });
    assert.equal(patch.statusCode, 400);
  });

  test('returns nearby businesses ordered by distance', async () => {
    const response = await app.inject({
      method: 'GET',
      url: `/api/businesses/nearby?lat=${CENTER.lat}&lng=${CENTER.lng}&radius=50000&limit=10`,
    });
    assert.equal(response.statusCode, 200);
    const body = response.json();
    assert.deepEqual(body.data.center, { latitude: CENTER.lat, longitude: CENTER.lng });
    assert.equal(body.data.radiusMeters, 50000);

    const ids = body.data.items.map((item: { id: string }) => item.id);
    assert.deepEqual(ids, [centerId, nearId, farId]);

    const distances = body.data.items.map((item: { distanceMeters: number }) => item.distanceMeters);
    assert.equal(distances[0], 0);
    assert.ok(distances[1] > 500 && distances[1] < 900, `near: ${distances[1]}`);
    assert.ok(distances[2] > 24_000 && distances[2] < 26_000, `far: ${distances[2]}`);
    assert.ok(distances[0] <= distances[1] && distances[1] <= distances[2]);
    assert.equal(body.data.items[0].latitude, CENTER.lat);
  });

  test('honours the nearby radius and kind filter', async () => {
    const tight = await app.inject({
      method: 'GET',
      url: `/api/businesses/nearby?lat=${CENTER.lat}&lng=${CENTER.lng}&radius=1000`,
    });
    assert.equal(tight.statusCode, 200);
    const ids = tight.json().data.items.map((item: { id: string }) => item.id);
    assert.deepEqual(ids, [centerId, nearId]);

    const byKind = await app.inject({
      method: 'GET',
      url: `/api/businesses/nearby?lat=${CENTER.lat}&lng=${CENTER.lng}&radius=50000&kind=store`,
    });
    assert.equal(byKind.statusCode, 200);
    assert.equal(byKind.json().data.items.length, 0);

    const missingCenter = await app.inject({ method: 'GET', url: '/api/businesses/nearby' });
    assert.equal(missingCenter.statusCode, 400);
  });

  test('filters geo points by bounding box', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/api/geo/points?bbox=-0.30,27.86,-0.28,27.89',
    });
    assert.equal(response.statusCode, 200);
    const body = response.json();
    assert.equal(body.ok, true);
    assert.equal(body.data.total, 2);
    assert.equal(body.data.truncated, false);
    const ids = body.data.items.map((item: { id: string }) => item.id).sort();
    assert.deepEqual(ids, [centerId, nearId].sort());
    assert.equal(body.data.items[0].distanceMeters, null);
    assert.ok(body.data.items[0].name);
    assert.ok(body.data.items[0].slug);
    assert.equal(body.data.items[0].kind, 'place');
    assert.equal(body.data.items[0].category, 'مقاهي');
    assert.equal(body.data.items[0].city, 'أدرار');
  });

  test('sorts geo points by distance when a center is supplied', async () => {
    const response = await app.inject({
      method: 'GET',
      url: `/api/geo/points?bbox=-0.30,27.86,-0.28,28.20&lat=${CENTER.lat}&lng=${CENTER.lng}&limit=1`,
    });
    assert.equal(response.statusCode, 200);
    const body = response.json();
    assert.equal(body.data.items.length, 1);
    assert.equal(body.data.items[0].id, centerId);
    assert.equal(body.data.items[0].distanceMeters, 0);
    assert.equal(body.data.total, 3);
    assert.equal(body.data.truncated, true);

    const widest = await app.inject({
      method: 'GET',
      url: `/api/geo/points?bbox=-0.30,27.86,-0.28,28.20&lat=${CENTER.lat}&lng=${CENTER.lng}`,
    });
    const ordered = widest.json().data.items.map((item: { id: string }) => item.id);
    assert.deepEqual(ordered, [centerId, nearId, farId]);
  });

  test('rejects bad geo point queries', async () => {
    const badBox = await app.inject({ method: 'GET', url: '/api/geo/points?bbox=1,2,3' });
    assert.equal(badBox.statusCode, 400);
    assert.equal(badBox.json().error.code, 'invalid_bbox');

    const halfCenter = await app.inject({ method: 'GET', url: '/api/geo/points?lat=27.8' });
    assert.equal(halfCenter.statusCode, 400);
    assert.equal(halfCenter.json().error.code, 'validation_error');
  });

  test('clusters geo points into grid cells', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/api/geo/clusters?bbox=-0.30,27.86,-0.28,28.20&zoom=11',
    });
    assert.equal(response.statusCode, 200);
    const body = response.json();
    assert.equal(body.data.total, 2);
    assert.equal(body.data.items.length, 2);

    const merged = body.data.items.find((item: { count: number }) => item.count === 2);
    assert.ok(merged, 'expected one cluster with two members');
    assert.equal(merged.id, undefined);
    assert.ok(merged.latitude > 27.86 && merged.latitude < 27.89);

    const single = body.data.items.find((item: { count: number }) => item.count === 1);
    assert.ok(single, 'expected one singleton cluster');
    assert.equal(single.id, farId);
    assert.equal(single.name, 'مقهى بعيد');
    assert.equal(single.kind, 'place');

    const tooMany = await app.inject({
      method: 'GET',
      url: '/api/geo/clusters?bbox=-0.30,27.86,-0.28,28.20&zoom=20',
    });
    assert.equal(tooMany.statusCode, 200);
    assert.equal(tooMany.json().data.total, 3);

    const noBox = await app.inject({ method: 'GET', url: '/api/geo/clusters' });
    assert.equal(noBox.statusCode, 400);
  });

  test('counts a view once per viewer per day', async () => {
    const headers = { 'user-agent': 'mizaj-test-viewer/1.0' };
    const before = await app.db.query('select views_count from businesses where id = $1', [
      centerId,
    ]);
    const start = Number(before.rows[0].views_count);
    const rowsBefore = await app.db.query(
      'select count(*)::int as total from business_views where business_id = $1',
      [centerId],
    );
    const baseRows = Number(rowsBefore.rows[0].total);

    for (let index = 0; index < 3; index += 1) {
      const response = await app.inject({
        method: 'GET',
        url: `/api/businesses/${centerId}`,
        headers,
      });
      assert.equal(response.statusCode, 200);
    }

    const afterRows = await app.db.query('select views_count from businesses where id = $1', [
      centerId,
    ]);
    assert.equal(Number(afterRows.rows[0].views_count), start + 1);

    const views = await app.db.query(
      'select count(*)::int as total from business_views where business_id = $1',
      [centerId],
    );
    assert.equal(Number(views.rows[0].total), baseRows + 1);

    // A signed-in viewer is tracked separately from the anonymous hash.
    const signedIn = await app.inject({
      method: 'GET',
      url: `/api/businesses/${centerId}`,
      headers: { ...auth(), 'user-agent': 'mizaj-test-viewer/1.0' },
    });
    assert.equal(signedIn.statusCode, 200);
    const afterUser = await app.db.query('select views_count from businesses where id = $1', [
      centerId,
    ]);
    assert.equal(Number(afterUser.rows[0].views_count), start + 2);
  });

  test('paginates business reviews', async () => {
    const extra = await app.db.query(
      `insert into users (telegram_id, first_name) values (900001, 'زائر'), (900002, 'زائرة')
       returning id`,
    );
    for (const [index, row] of extra.rows.entries()) {
      await app.db.query(
        `insert into reviews (business_id, user_id, rating, body, created_at)
         values ($1, $2, $3, $4, now() - make_interval(mins => $5))`,
        [businessId, row.id, index === 0 ? 3 : 2, `مراجعة ${index + 2}`, index + 1],
      );
    }

    const first = await app.inject({
      method: 'GET',
      url: `/api/businesses/${businessId}/reviews?page=1&limit=2`,
    });
    assert.equal(first.statusCode, 200);
    const firstBody = first.json();
    assert.equal(firstBody.data.total, 3);
    assert.equal(firstBody.data.page, 1);
    assert.equal(firstBody.data.limit, 2);
    assert.equal(firstBody.data.items.length, 2);

    const second = await app.inject({
      method: 'GET',
      url: `/api/businesses/${businessId}/reviews?page=2&limit=2`,
    });
    assert.equal(second.statusCode, 200);
    const secondBody = second.json();
    assert.equal(secondBody.data.items.length, 1);
    assert.equal(secondBody.data.total, 3);
    assert.notEqual(secondBody.data.items[0].id, firstBody.data.items[0].id);

    const missing = await app.inject({
      method: 'GET',
      url: '/api/businesses/00000000-0000-0000-0000-000000000000/reviews',
    });
    assert.equal(missing.statusCode, 404);
  });
});
