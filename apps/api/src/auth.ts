import { createHmac, timingSafeEqual } from 'node:crypto';
import jwt from 'jsonwebtoken';
import type { FastifyRequest } from 'fastify';
import type { AppConfig } from './config.js';
import { ApiError } from './errors.js';
import type { AuthContext, TelegramUser, ValidatedInitData } from './types.js';

const HASH_PATTERN = /^[0-9a-f]{64}$/i;
const MAX_INIT_DATA_LENGTH = 16 * 1024;

function unauthorized(message = 'جلستك غير صالحة. أعد فتح التطبيق من تلغرام.'): ApiError {
  return new ApiError(401, 'unauthorized', message);
}

export function validateInitData(
  initData: string,
  botToken: string,
  maxAgeSeconds: number,
): ValidatedInitData {
  if (!initData || typeof initData !== 'string' || initData.length > MAX_INIT_DATA_LENGTH) {
    throw unauthorized('بيانات تلغرام غير صالحة.');
  }

  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  if (!hash || !HASH_PATTERN.test(hash)) {
    throw unauthorized('توقيع تلغرام مفقود أو غير صالح.');
  }

  params.delete('hash');
  const entries = [...params.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  const dataCheckString = entries.map(([key, value]) => `${key}=${value}`).join('\n');

  const secretKey = createHmac('sha256', 'WebAppData').update(botToken).digest();
  const computed = createHmac('sha256', secretKey).update(dataCheckString).digest();
  const received = Buffer.from(hash, 'hex');

  if (received.length !== computed.length || !timingSafeEqual(received, computed)) {
    throw unauthorized('تعذّر التحقق من هوية تلغرام.');
  }

  const authDate = Number(params.get('auth_date'));
  if (!Number.isFinite(authDate) || authDate <= 0) {
    throw unauthorized('تاريخ جلسة تلغرام غير صالح.');
  }

  const now = Math.floor(Date.now() / 1000);
  if (authDate > now + 300) {
    throw unauthorized('تاريخ جلسة تلغرام في المستقبل.');
  }
  if (now - authDate > maxAgeSeconds) {
    throw unauthorized('انتهت صلاحية جلسة تلغرام. أعد فتح التطبيق.');
  }

  const rawUser = params.get('user');
  if (!rawUser) {
    throw unauthorized('بيانات المستخدم غير موجودة.');
  }

  let user: TelegramUser;
  try {
    user = JSON.parse(rawUser) as TelegramUser;
  } catch {
    throw unauthorized('بيانات المستخدم غير صالحة.');
  }

  if (
    !user ||
    typeof user.id !== 'number' ||
    !Number.isSafeInteger(user.id) ||
    user.id <= 0 ||
    typeof user.first_name !== 'string' ||
    user.first_name.trim().length === 0
  ) {
    throw unauthorized('هوية المستخدم غير صالحة.');
  }

  return {
    user: {
      ...user,
      first_name: user.first_name.trim().slice(0, 128),
      last_name: user.last_name?.trim().slice(0, 128),
      username: user.username?.trim().slice(0, 64),
      language_code: user.language_code?.trim().slice(0, 16),
      photo_url: user.photo_url?.trim().slice(0, 2048),
    },
    authDate,
    queryId: params.get('query_id') ?? undefined,
    startParam: params.get('start_param') ?? undefined,
  };
}

export interface SessionUser {
  id: string;
  telegramId: string;
}

export function signSession(config: AppConfig, user: SessionUser): string {
  return jwt.sign({ tg: user.telegramId }, config.jwtSecret, {
    subject: user.id,
    issuer: 'mizaj-api',
    audience: 'mizaj-web',
    algorithm: 'HS256',
    expiresIn: '7d',
  });
}

export function verifySession(config: AppConfig, token: string): AuthContext {
  try {
    const decoded = jwt.verify(token, config.jwtSecret, {
      algorithms: ['HS256'],
      issuer: 'mizaj-api',
      audience: 'mizaj-web',
    });

    if (
      typeof decoded !== 'object' ||
      decoded === null ||
      typeof decoded.sub !== 'string' ||
      typeof decoded.tg !== 'string'
    ) {
      throw new Error('Malformed token');
    }

    return { userId: decoded.sub, telegramId: decoded.tg };
  } catch {
    throw unauthorized();
  }
}

function bearerToken(request: FastifyRequest): string | null {
  const header = request.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  return token.length > 0 ? token : null;
}

export function createAuthenticate(config: AppConfig) {
  return async function authenticate(request: FastifyRequest): Promise<void> {
    const token = bearerToken(request);
    if (!token) throw unauthorized('يلزم تسجيل الدخول.');
    request.auth = verifySession(config, token);
  };
}

export function createOptionalAuth(config: AppConfig) {
  return async function optionalAuth(request: FastifyRequest): Promise<void> {
    const token = bearerToken(request);
    if (!token) return;
    try {
      request.auth = verifySession(config, token);
    } catch {
      request.auth = undefined;
    }
  };
}
