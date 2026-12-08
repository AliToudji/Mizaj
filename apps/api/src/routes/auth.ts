import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { signSession, validateInitData } from '../auth.js';
import { mapUser } from '../mappers.js';
import { getUserById, upsertTelegramUser } from '../services/users.js';

const authBody = z.object({
  initData: z.string().min(1).max(16 * 1024),
});

export async function authRoutes(app: FastifyInstance): Promise<void> {
  app.post('/api/auth/telegram', {
    config: {
      rateLimit: { max: 20, timeWindow: '1 minute' },
    },
  }, async (request, reply) => {
    const body = authBody.parse(request.body);
    const validated = validateInitData(
      body.initData,
      app.config.telegramBotToken,
      app.config.authMaxAgeSeconds,
    );

    const { user, isNew } = await upsertTelegramUser(app.db, validated.user);
    const token = signSession(app.config, {
      id: user.id,
      telegramId: String(user.telegram_id),
    });

    return reply.send({
      ok: true,
      data: {
        token,
        isNew,
        user: mapUser(user),
      },
    });
  });

  app.get('/api/me', { preHandler: app.authenticate }, async (request, reply) => {
    const user = await getUserById(app.db, request.auth!.userId);
    if (!user) {
      return reply.code(401).send({
        ok: false,
        error: { code: 'unauthorized', message: 'الحساب غير موجود.' },
      });
    }
    return reply.send({ ok: true, data: { user } });
  });
}
