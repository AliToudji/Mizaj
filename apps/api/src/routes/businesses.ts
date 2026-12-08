import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { ApiError } from '../errors.js';
import {
  approveBusiness,
  createBusiness,
  getBusiness,
  getFavorites,
  getMyBusinesses,
  hideBusiness,
  hideReview,
  listBusinesses,
  listPendingBusinesses,
  rejectBusiness,
  toggleFavorite,
  updateBusiness,
  upsertReview,
} from '../services/businesses.js';
import { getUserRole } from '../services/users.js';

const kindSchema = z.enum(['store', 'place', 'service']);

const listQuery = z.object({
  kind: kindSchema.optional(),
  q: z.string().max(100).optional().default(''),
  category: z.string().max(60).optional().default(''),
  city: z.string().max(60).optional().default(''),
  sort: z.enum(['newest', 'rating', 'reviews', 'name']).optional().default('newest'),
  page: z.coerce.number().int().min(1).max(100).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

const idParams = z.object({
  id: z.string().min(1).max(120),
});

const contactsSchema = z
  .object({
    phone: z.string().trim().max(40).optional(),
    whatsapp: z.string().trim().max(40).optional(),
    website: z.string().trim().max(300).optional(),
    email: z.string().trim().max(200).optional(),
    telegram: z.string().trim().max(100).optional(),
    instagram: z.string().trim().max(100).optional(),
  })
  .strict()
  .refine((value) => Object.values(value).some((item) => Boolean(item && item.trim())), {
    message: 'أضف وسيلة تواصل واحدة على الأقل.',
  });

const businessBody = z.object({
  kind: kindSchema,
  name: z.string().trim().min(2).max(80),
  category: z.string().trim().min(2).max(40),
  description: z.string().trim().max(2000).optional().nullable(),
  city: z.string().trim().min(2).max(40),
  address: z.string().trim().max(200).optional().nullable(),
  contacts: contactsSchema,
  openingHours: z.string().trim().max(200).optional().nullable(),
});

const businessPatch = businessBody.partial();

const reviewBody = z.object({
  rating: z.coerce.number().int().min(1).max(5),
  body: z.string().trim().max(2000).optional().nullable(),
});

const uuidParams = z.object({
  id: z.string().uuid(),
});

async function requireAdmin(app: FastifyInstance, request: FastifyRequest) {
  const role = await getUserRole(app.db, request.auth!.userId);
  if (role !== 'admin') {
    throw new ApiError(403, 'forbidden', 'هذه العملية للمشرفين فقط.');
  }
}

export async function businessRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/businesses', { preHandler: app.optionalAuth }, async (request, reply) => {
    const query = listQuery.parse(request.query);
    const offset = (query.page - 1) * query.limit;
    const result = await listBusinesses(
      app.db,
      {
        kind: query.kind,
        q: query.q,
        category: query.category,
        city: query.city,
        sort: query.sort,
        limit: query.limit,
        offset,
      },
      request.auth?.userId ?? null,
    );

    return reply.send({
      ok: true,
      data: {
        ...result,
        page: query.page,
        limit: query.limit,
      },
    });
  });

  app.get('/api/businesses/mine', { preHandler: app.authenticate }, async (request, reply) => {
    const items = await getMyBusinesses(app.db, request.auth!.userId);
    return reply.send({ ok: true, data: { items } });
  });

  app.get('/api/businesses/:id', { preHandler: app.optionalAuth }, async (request, reply) => {
    const params = idParams.parse(request.params);
    const result = await getBusiness(app.db, params.id, request.auth?.userId ?? null);
    return reply.send({ ok: true, data: result });
  });

  app.get('/api/favorites', { preHandler: app.authenticate }, async (request, reply) => {
    const items = await getFavorites(app.db, request.auth!.userId);
    return reply.send({ ok: true, data: { items } });
  });

  app.post('/api/businesses', { preHandler: app.authenticate }, async (request, reply) => {
    const body = businessBody.parse(request.body);
    const business = await createBusiness(app.db, request.auth!.userId, body);
    return reply.code(201).send({ ok: true, data: { business } });
  });

  app.post('/api/businesses/suggestions', { preHandler: app.authenticate }, async (request, reply) => {
    const body = businessBody.parse(request.body);
    const business = await createBusiness(app.db, request.auth!.userId, body, 'pending');
    return reply.code(201).send({ ok: true, data: { business } });
  });

  app.patch('/api/businesses/:id', { preHandler: app.authenticate }, async (request, reply) => {
    const params = uuidParams.parse(request.params);
    const body = businessPatch.parse(request.body);
    const business = await updateBusiness(app.db, request.auth!.userId, params.id, body);
    return reply.send({ ok: true, data: { business } });
  });

  app.delete('/api/businesses/:id', { preHandler: app.authenticate }, async (request, reply) => {
    const params = uuidParams.parse(request.params);
    const result = await hideBusiness(app.db, request.auth!.userId, params.id);
    return reply.send({ ok: true, data: result });
  });

  app.post('/api/businesses/:id/favorite', { preHandler: app.authenticate }, async (request, reply) => {
    const params = uuidParams.parse(request.params);
    const result = await toggleFavorite(app.db, request.auth!.userId, params.id);
    return reply.send({ ok: true, data: result });
  });

  app.post('/api/businesses/:id/reviews', { preHandler: app.authenticate }, async (request, reply) => {
    const params = uuidParams.parse(request.params);
    const body = reviewBody.parse(request.body);
    const review = await upsertReview(
      app.db,
      request.auth!.userId,
      params.id,
      body.rating,
      body.body ?? null,
    );
    return reply.code(201).send({ ok: true, data: { review } });
  });

  app.delete('/api/reviews/:id', { preHandler: app.authenticate }, async (request, reply) => {
    const params = uuidParams.parse(request.params);
    const result = await hideReview(app.db, request.auth!.userId, params.id);
    return reply.send({ ok: true, data: result });
  });

  app.get('/api/admin/businesses/pending', { preHandler: app.authenticate }, async (request, reply) => {
    await requireAdmin(app, request);
    const items = await listPendingBusinesses(app.db);
    return reply.send({ ok: true, data: { items } });
  });

  app.post('/api/admin/businesses/:id/approve', { preHandler: app.authenticate }, async (request, reply) => {
    await requireAdmin(app, request);
    const params = uuidParams.parse(request.params);
    const business = await approveBusiness(app.db, params.id, request.auth!.userId);
    return reply.send({ ok: true, data: { business } });
  });

  app.post('/api/admin/businesses/:id/reject', { preHandler: app.authenticate }, async (request, reply) => {
    await requireAdmin(app, request);
    const params = uuidParams.parse(request.params);
    const result = await rejectBusiness(app.db, params.id, request.auth!.userId);
    return reply.send({ ok: true, data: result });
  });
}
