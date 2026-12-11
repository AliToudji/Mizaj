import Fastify from 'fastify';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import { createAuthenticate, createOptionalAuth } from './auth.js';
import type { AppConfig } from './config.js';
import { createPool } from './db.js';
import { isApiError } from './errors.js';
import { authRoutes } from './routes/auth.js';
import { businessRoutes } from './routes/businesses.js';
import { geoRoutes } from './routes/geo.js';
import { homeRoutes } from './routes/home.js';
import { mediaRoutes } from './routes/media.js';
import { userRoutes } from './routes/users.js';
import './types.js';

export async function buildApp(config: AppConfig) {
  const db = createPool(config.databaseUrl);

  const app = Fastify({
    logger:
      config.nodeEnv === 'test'
        ? false
        : {
            level: config.logLevel,
            redact: {
              paths: ['req.headers.authorization', 'req.headers.cookie', 'body.initData'],
              censor: '[redacted]',
            },
          },
    bodyLimit: 64 * 1024,
    trustProxy: true,
    disableRequestLogging: config.nodeEnv === 'production',
  });

  app.decorate('config', config);
  app.decorate('db', db);
  app.decorate('authenticate', createAuthenticate(config));
  app.decorate('optionalAuth', createOptionalAuth(config));

  await app.register(helmet, {
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  });

  await app.register(cors, {
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      const allowed = config.corsOrigins.includes(origin);
      return callback(null, allowed);
    },
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    maxAge: 86400,
  });

  await app.register(rateLimit, {
    max: 240,
    timeWindow: '1 minute',
    errorResponseBuilder: () => ({
      ok: false,
      error: {
        code: 'rate_limited',
        message: 'محاولات كثيرة. انتظر قليلًا ثم أعد المحاولة.',
      },
    }),
  });

  app.get('/health', async (_request, reply) => {
    try {
      await app.db.query('select 1');
      return reply.send({
        ok: true,
        data: { service: 'mizaj-api', db: 'up', time: new Date().toISOString() },
      });
    } catch {
      return reply.code(503).send({
        ok: false,
        error: { code: 'db_unavailable', message: 'قاعدة البيانات غير متاحة.' },
      });
    }
  });

  app.setErrorHandler((error, request, reply) => {
    if (isApiError(error)) {
      return reply.code(error.statusCode).send({
        ok: false,
        error: { code: error.code, message: error.message },
      });
    }

    const zodError = error as {
      name?: string;
      issues?: Array<{ path?: Array<string | number>; message?: string }>;
    };
    if (zodError?.name === 'ZodError' && Array.isArray(zodError.issues)) {
      return reply.code(400).send({
        ok: false,
        error: {
          code: 'validation_error',
          message: 'تحقق من البيانات المدخلة.',
          details: zodError.issues.map((issue) => ({
            path: (issue.path ?? []).join('.'),
            message: issue.message ?? 'قيمة غير صالحة.',
          })),
        },
      });
    }

    const pgCode = (error as { code?: string }).code;
    if (pgCode === '23505') {
      return reply.code(409).send({
        ok: false,
        error: { code: 'conflict', message: 'هذه البيانات موجودة مسبقًا.' },
      });
    }
    if (pgCode === '23503' || pgCode === '22P02') {
      return reply.code(400).send({
        ok: false,
        error: { code: 'invalid_reference', message: 'مرجع غير صالح في البيانات.' },
      });
    }

    const statusCode = (error as { statusCode?: number }).statusCode;
    if (statusCode && statusCode >= 400 && statusCode < 500) {
      return reply.code(statusCode).send({
        ok: false,
        error: {
          code: statusCode === 429 ? 'rate_limited' : 'bad_request',
          message:
            statusCode === 429
              ? 'محاولات كثيرة. انتظر قليلًا ثم أعد المحاولة.'
              : (error as Error).message,
        },
      });
    }

    request.log.error({ err: error }, 'Unhandled API error');
    return reply.code(500).send({
      ok: false,
      error: { code: 'internal_error', message: 'حدث خطأ غير متوقع. حاول لاحقًا.' },
    });
  });

  app.setNotFoundHandler((_request, reply) => {
    return reply.code(404).send({
      ok: false,
      error: { code: 'not_found', message: 'المسار غير موجود.' },
    });
  });

  await app.register(authRoutes);
  await app.register(userRoutes);
  await app.register(homeRoutes);
  await app.register(businessRoutes);
  await app.register(mediaRoutes);
  await app.register(geoRoutes);

  app.addHook('onClose', async () => {
    await db.end();
  });

  return app;
}
