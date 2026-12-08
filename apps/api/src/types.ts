import type { Pool } from 'pg';
import type { preHandlerHookHandler } from 'fastify';
import type { AppConfig } from './config.js';

export interface TelegramUser {
  id: number;
  first_name: string;
  last_name?: string;
  username?: string;
  language_code?: string;
  is_premium?: boolean;
  photo_url?: string;
}

export interface ValidatedInitData {
  user: TelegramUser;
  authDate: number;
  queryId?: string;
  startParam?: string;
}

export interface AuthContext {
  userId: string;
  telegramId: string;
}

declare module 'fastify' {
  interface FastifyInstance {
    config: AppConfig;
    db: Pool;
    authenticate: preHandlerHookHandler;
    optionalAuth: preHandlerHookHandler;
  }

  interface FastifyRequest {
    auth?: AuthContext;
  }
}
