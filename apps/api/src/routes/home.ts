import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { getHome, searchAll, searchSuggestions } from '../services/businesses.js';

const searchQuery = z.object({
  q: z.string().max(100).optional().default(''),
});

export async function homeRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/home', { preHandler: app.optionalAuth }, async (request, reply) => {
    const data = await getHome(app.db, request.auth?.userId ?? null);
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
    const [categories, cities] = await Promise.all([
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
    ]);

    return reply.send({
      ok: true,
      data: {
        categories: categories.rows.map((row) => ({
          category: row.category,
          count: Number(row.count),
        })),
        cities: cities.rows.map((row) => ({
          city: row.city,
          count: Number(row.count),
        })),
        kinds: ['store', 'place', 'service'],
      },
    });
  });
}
