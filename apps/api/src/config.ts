export interface AppConfig {
  nodeEnv: 'development' | 'test' | 'production';
  port: number;
  host: string;
  databaseUrl: string;
  telegramBotToken: string;
  jwtSecret: string;
  corsOrigins: string[];
  authMaxAgeSeconds: number;
  logLevel: string;
  uploadDir: string;
  maxUploadMb: number;
}

const DEFAULT_ORIGINS = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'https://mizaj.asynctric.cc.cd',
];

function parseOrigins(value: string | undefined): string[] {
  if (!value) return DEFAULT_ORIGINS;
  return value
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
}

function requireValue(name: string, value: string | undefined): string {
  if (!value || value.trim() === '') {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

export function loadConfig(overrides: Partial<AppConfig> = {}): AppConfig {
  const nodeEnv =
    overrides.nodeEnv ?? ((process.env.NODE_ENV ?? 'development') as AppConfig['nodeEnv']);
  const config: AppConfig = {
    nodeEnv,
    port: overrides.port ?? Number(process.env.PORT ?? 8787),
    host: overrides.host ?? process.env.HOST ?? '127.0.0.1',
    databaseUrl:
      overrides.databaseUrl ?? requireValue('DATABASE_URL', process.env.DATABASE_URL),
    telegramBotToken:
      overrides.telegramBotToken ??
      requireValue('TELEGRAM_BOT_TOKEN', process.env.TELEGRAM_BOT_TOKEN),
    jwtSecret:
      overrides.jwtSecret ?? requireValue('JWT_SECRET', process.env.JWT_SECRET),
    corsOrigins: overrides.corsOrigins ?? parseOrigins(process.env.CORS_ORIGINS),
    authMaxAgeSeconds:
      overrides.authMaxAgeSeconds ?? Number(process.env.AUTH_MAX_AGE_SECONDS ?? 86400),
    logLevel: overrides.logLevel ?? process.env.LOG_LEVEL ?? 'info',
    uploadDir: overrides.uploadDir ?? process.env.UPLOAD_DIR ?? './uploads',
    maxUploadMb: overrides.maxUploadMb ?? Number(process.env.MAX_UPLOAD_MB ?? 5),
  };

  if (config.jwtSecret.length < 32) {
    throw new Error('JWT_SECRET must be at least 32 characters');
  }
  if (!Number.isFinite(config.port) || config.port <= 0) {
    throw new Error('PORT must be a positive number');
  }
  if (!Number.isFinite(config.maxUploadMb) || config.maxUploadMb <= 0) {
    throw new Error('MAX_UPLOAD_MB must be a positive number');
  }
  return config;
}
