import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  addBusinessImage,
  deleteBusinessImage,
  setBusinessCoverImage,
  statUploadedFile,
} from '../services/media.js';

const businessParams = z.object({
  id: z.string().uuid(),
});

const imageParams = z.object({
  id: z.string().uuid(),
});

const coverParams = z.object({
  id: z.string().uuid(),
  imageId: z.string().uuid(),
});

const uploadBody = z.object({
  dataUrl: z.string().min(32).max(12_000_000),
  caption: z.string().trim().max(160).optional().nullable(),
});

const filenameParams = z.object({
  filename: z.string().min(3).max(120),
});

export async function mediaRoutes(app: FastifyInstance): Promise<void> {
  const maxBytes = Math.max(1, app.config.maxUploadMb) * 1024 * 1024;
  // Base64 inflates the payload by ~33%; leave room for the JSON envelope.
  const bodyLimit = Math.ceil(maxBytes * 1.45) + 64 * 1024;

  app.post(
    '/api/businesses/:id/images',
    { preHandler: app.authenticate, bodyLimit },
    async (request, reply) => {
      const params = businessParams.parse(request.params);
      const body = uploadBody.parse(request.body);
      const image = await addBusinessImage(app.db, {
        businessId: params.id,
        userId: request.auth!.userId,
        dataUrl: body.dataUrl,
        caption: body.caption ?? null,
        uploadDir: app.config.uploadDir,
        maxBytes,
      });
      return reply.code(201).send({ ok: true, data: { image } });
    },
  );

  app.delete('/api/images/:id', { preHandler: app.authenticate }, async (request, reply) => {
    const params = imageParams.parse(request.params);
    const result = await deleteBusinessImage(app.db, {
      imageId: params.id,
      userId: request.auth!.userId,
      uploadDir: app.config.uploadDir,
    });
    return reply.send({ ok: true, data: result });
  });

  app.post(
    '/api/businesses/:id/images/:imageId/cover',
    { preHandler: app.authenticate },
    async (request, reply) => {
      const params = coverParams.parse(request.params);
      const image = await setBusinessCoverImage(app.db, {
        businessId: params.id,
        imageId: params.imageId,
        userId: request.auth!.userId,
      });
      return reply.send({ ok: true, data: { image } });
    },
  );

  app.get('/uploads/:filename', async (request, reply) => {
    const params = filenameParams.parse(request.params);
    const file = await statUploadedFile(app.config.uploadDir, params.filename);
    if (!file) {
      return reply.code(404).send({
        ok: false,
        error: { code: 'not_found', message: 'الصورة غير موجودة.' },
      });
    }

    reply.header('content-type', file.contentType);
    reply.header('content-length', file.size);
    reply.header('cache-control', 'public, max-age=31536000, immutable');
    reply.header('x-content-type-options', 'nosniff');
    return reply.send(file.stream());
  });
}
