import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { ApiError } from '../errors.js';
import type { GeoBbox } from '../services/geo.js';
import { clusterGeoPoints, listGeoPoints } from '../services/geo.js';

const kindSchema = z.enum(['store', 'place', 'service']);

/** Empty query params (`?lat=`) mean "not provided" rather than 0. */
function emptyToUndefined(value: unknown): unknown {
  if (value === '' || value === null) return undefined;
  return value;
}

function coordinateField(min: number, max: number, label: string) {
  const message = `${label} يجب أن يكون بين ${min} و${max}.`;
  return z.preprocess(
    emptyToUndefined,
    z.coerce
      .number({ invalid_type_error: `${label} غير صالح.` })
      .finite(`${label} غير صالح.`)
      .min(min, { message })
      .max(max, { message })
      .optional(),
  );
}

const latField = coordinateField(-90, 90, 'خط العرض');
const lngField = coordinateField(-180, 180, 'خط الطول');

// Length is capped here; the exact shape is validated by parseBbox so every
// bbox problem reports the same `invalid_bbox` code.
const bboxField = z
  .string({ required_error: 'حدود الإطار مطلوبة.', invalid_type_error: 'حدود الإطار غير صالحة.' })
  .trim()
  .max(160, { message: 'حدود الإطار طويلة جدًا.' });

const pointsQuery = z
  .object({
    bbox: bboxField.optional(),
    lat: latField,
    lng: lngField,
    kind: kindSchema.optional(),
    category: z.string().trim().max(60).optional(),
    q: z.string().trim().max(100, { message: 'نص البحث طويل جدًا.' }).optional(),
    limit: z.coerce.number().int().min(1).max(500).default(300),
  })
  .refine((value) => (value.lat === undefined) === (value.lng === undefined), {
    message: 'مرّر خط العرض وخط الطول معًا أو اتركهما بدون قيمة.',
    path: ['lat'],
  });

const clustersQuery = z.object({
  bbox: bboxField,
  zoom: z.coerce.number().int().min(3).max(20).default(11),
  kind: kindSchema.optional(),
  category: z.string().trim().max(60).optional(),
  q: z.string().trim().max(100, { message: 'نص البحث طويل جدًا.' }).optional(),
});

/** `minLng,minLat,maxLng,maxLat` → a validated bounding box. */
export function parseBbox(raw: string): GeoBbox {
  const parts = raw.split(',');
  if (parts.length !== 4) {
    throw new ApiError(400, 'invalid_bbox', 'حدود الإطار يجب أن تتكون من أربعة أرقام.');
  }
  const numbers = parts.map((part) => (part.trim() === '' ? Number.NaN : Number(part.trim())));
  if (numbers.some((value) => !Number.isFinite(value))) {
    throw new ApiError(400, 'invalid_bbox', 'حدود الإطار تحتوي على قيمة غير رقمية.');
  }

  const [minLng, minLat, maxLng, maxLat] = numbers;
  if (minLng < -180 || maxLng > 180 || minLat < -90 || maxLat > 90) {
    throw new ApiError(400, 'invalid_bbox', 'حدود الإطار خارج النطاق الجغرافي المسموح.');
  }
  if (minLng >= maxLng || minLat >= maxLat) {
    throw new ApiError(400, 'invalid_bbox', 'حدود الإطار غير مرتّبة: يجب أن يكون الحد الأدنى أصغر.');
  }

  return { minLng, minLat, maxLng, maxLat };
}

export async function geoRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/geo/points', { preHandler: app.optionalAuth }, async (request, reply) => {
    const query = pointsQuery.parse(request.query);
    const data = await listGeoPoints(
      app.db,
      {
        bbox: query.bbox ? parseBbox(query.bbox) : null,
        kind: query.kind ?? null,
        category: query.category ?? null,
        q: query.q ?? null,
        lat: query.lat ?? null,
        lng: query.lng ?? null,
        limit: query.limit,
      },
      request.auth?.userId ?? null,
    );
    return reply.send({ ok: true, data });
  });

  app.get('/api/geo/clusters', { preHandler: app.optionalAuth }, async (request, reply) => {
    const query = clustersQuery.parse(request.query);
    const data = await clusterGeoPoints(app.db, {
      bbox: parseBbox(query.bbox),
      zoom: query.zoom,
      kind: query.kind ?? null,
      category: query.category ?? null,
      q: query.q ?? null,
    });
    return reply.send({ ok: true, data });
  });
}
