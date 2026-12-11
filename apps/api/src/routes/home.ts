import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { TtlCache } from '../cache.js';
import { getHome, searchAll, searchSuggestions } from '../services/businesses.js';

const searchQuery = z.object({
  q: z.string().max(100).optional().default(''),
});

const HOME_CACHE_TTL_MS = 60_000;

type HomePayload = Awaited<ReturnType<typeof getHome>>;
type MetaPayload = {
  categories: Array<{ category: string; count: number }>;
  cities: Array<{ city: string; count: number }>;
  kinds: string[];
  kindStats: Array<{ kind: string; count: number }>;
  kindCategories: Array<{ kind: string; category: string; count: number }>;
  kindCities: Array<{ kind: string; city: string; count: number }>;
};

export async function homeRoutes(app: FastifyInstance): Promise<void> {
  // Per-app caches: the home payload carries per-user `isFavorite` flags, so
  // only the anonymous variant is ever cached. Authenticated requests always
  // hit the database and are marked private.
  const homeCache = new TtlCache<HomePayload>({ ttlMs: HOME_CACHE_TTL_MS, maxEntries: 2 });
  const metaCache = new TtlCache<MetaPayload>({ ttlMs: HOME_CACHE_TTL_MS, maxEntries: 2 });

  app.get('/api/home', { preHandler: app.optionalAuth }, async (request, reply) => {
    const userId = request.auth?.userId ?? null;
    if (userId) {
      reply.header('cache-control', 'private, no-store');
      const data = await getHome(app.db, userId);
      return reply.send({ ok: true, data });
    }

    reply.header('cache-control', 'public, max-age=30');
    const cached = homeCache.get('anon');
    if (cached) return reply.send({ ok: true, data: cached });

    const data = await getHome(app.db, null);
    homeCache.set('anon', data);
    return reply.send({ ok: true, data });
  });

  app.get('/api/search', { preHandler: app.optionalAuth }, async (request, reply) => {
    const query = searchQuery.parse(request.query);
    const data = await searchAll(app.db, query.q, request.auth?.userId ?? null);
    return reply.send({ ok: true, data });
  });

  app.get('/api/suggest', async (request, reply) => {
    const query = searchQuery.parse(request.query);
    const data = await searchSuggestions(app.db, query.q);
    return reply.send({ ok: true, data });
  });

  app.get('/api/meta', async (_request, reply) => {
    reply.header('cache-control', 'public, max-age=30');
    const cached = metaCache.get('all');
    if (cached) return reply.send({ ok: true, data: cached });

    const [categories, cities, kindStats, kindCategories, kindCities] = await Promise.all([
      app.db.query(
        `select category, count(*)::int as count
         from businesses
         where status = 'published'
         group by category
         order by count desc, category asc`,
      ),
      app.db.query(
        `select city, count(*)::int as count
         from businesses
         where status = 'published' and city is not null and city <> ''
         group by city
         order by count desc, city asc`,
      ),
      app.db.query(
        `select kind, count(*)::int as count
         from businesses
         where status = 'published'
         group by kind
         order by count desc, kind asc`,
      ),
      app.db.query(
        `select kind, category, count(*)::int as count
         from businesses
         where status = 'published'
         group by kind, category
         order by kind asc, count desc, category asc`,
      ),
      app.db.query(
        `select kind, city, count(*)::int as count
         from businesses
         where status = 'published' and city is not null and city <> ''
         group by kind, city
         order by kind asc, count desc, city asc`,
      ),
    ]);

    const data: MetaPayload = {
      categories: categories.rows.map((row) => ({
        category: row.category,
        count: Number(row.count),
      })),
      cities: cities.rows.map((row) => ({
        city: row.city,
        count: Number(row.count),
      })),
      kinds: ['store', 'place', 'service'],
      kindStats: kindStats.rows.map((row) => ({
        kind: row.kind,
        count: Number(row.count),
      })),
      kindCategories: kindCategories.rows.map((row) => ({
        kind: row.kind,
        category: row.category,
        count: Number(row.count),
      })),
      kindCities: kindCities.rows.map((row) => ({
        kind: row.kind,
        city: row.city,
        count: Number(row.count),
      })),
    };
    metaCache.set('all', data);

    return reply.send({ ok: true, data });
  });
}
