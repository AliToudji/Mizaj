import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { getPerson, listPeople } from '../services/users.js';

const peopleQuery = z.object({
  q: z.string().max(100).optional().default(''),
  page: z.coerce.number().int().min(1).max(100).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

const idParams = z.object({
  id: z.string().uuid(),
});

export async function userRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/people', { preHandler: app.optionalAuth }, async (request, reply) => {
    const query = peopleQuery.parse(request.query);
    const offset = (query.page - 1) * query.limit;
    const result = await listPeople(app.db, {
      q: query.q,
      limit: query.limit,
      offset,
    });
    return reply.send({ ok: true, data: result });
  });

  app.get('/api/people/:id', { preHandler: app.optionalAuth }, async (request, reply) => {
    const params = idParams.parse(request.params);
    const result = await getPerson(app.db, params.id);
    if (!result) {
      return reply.code(404).send({
        ok: false,
        error: { code: 'user_not_found', message: 'المستخدم غير موجود.' },
      });
    }
    return reply.send({ ok: true, data: result });
  });
}
