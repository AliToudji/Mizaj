import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  getFollowingFeed,
  listFollowers,
  listFollowing,
  toggleFollow,
} from '../services/social.js';
import { getPerson, listPeople } from '../services/users.js';

const peopleQuery = z.object({
  q: z.string().max(100).optional().default(''),
  page: z.coerce.number().int().min(1).max(100).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

const pageQuery = z.object({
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
    const result = await listPeople(
      app.db,
      {
        q: query.q,
        limit: query.limit,
        offset,
      },
      request.auth?.userId ?? null,
    );
    return reply.send({
      ok: true,
      data: { ...result, page: query.page, limit: query.limit },
    });
  });

  app.get('/api/people/:id', { preHandler: app.optionalAuth }, async (request, reply) => {
    const params = idParams.parse(request.params);
    const result = await getPerson(app.db, params.id, request.auth?.userId ?? null);
    if (!result) {
      return reply.code(404).send({
        ok: false,
        error: { code: 'user_not_found', message: 'المستخدم غير موجود.' },
      });
    }
    return reply.send({ ok: true, data: result });
  });

  app.post('/api/users/:id/follow', { preHandler: app.authenticate }, async (request, reply) => {
    const params = idParams.parse(request.params);
    const result = await toggleFollow(app.db, request.auth!.userId, params.id);
    return reply.send({ ok: true, data: result });
  });

  app.get('/api/users/:id/followers', { preHandler: app.optionalAuth }, async (request, reply) => {
    const params = idParams.parse(request.params);
    const query = pageQuery.parse(request.query);
    const result = await listFollowers(
      app.db,
      params.id,
      request.auth?.userId ?? null,
      query.limit,
      (query.page - 1) * query.limit,
    );
    return reply.send({
      ok: true,
      data: { ...result, page: query.page, limit: query.limit },
    });
  });

  app.get('/api/users/:id/following', { preHandler: app.optionalAuth }, async (request, reply) => {
    const params = idParams.parse(request.params);
    const query = pageQuery.parse(request.query);
    const result = await listFollowing(
      app.db,
      params.id,
      request.auth?.userId ?? null,
      query.limit,
      (query.page - 1) * query.limit,
    );
    return reply.send({
      ok: true,
      data: { ...result, page: query.page, limit: query.limit },
    });
  });

  app.get('/api/feed/following', { preHandler: app.authenticate }, async (request, reply) => {
    const query = pageQuery.parse(request.query);
    const result = await getFollowingFeed(
      app.db,
      request.auth!.userId,
      query.limit,
      (query.page - 1) * query.limit,
    );
    return reply.send({
      ok: true,
      data: { ...result, page: query.page, limit: query.limit },
    });
  });
}
