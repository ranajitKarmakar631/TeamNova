export interface RedisConnectionConfig {
  host: string;
  port: number;
  password?: string;
  maxRetriesPerRequest: null;
  connectTimeout: number;
  lazyConnect?: boolean;
  enableReadyCheck: boolean;
  retryStrategy: (times: number) => number | null;
  tls?: Record<string, never>;
}

/**
 * Builds BullMQ-compatible Redis connection options with backoff and optional TLS.
 */
export const getRedisConfig = (): RedisConnectionConfig => {
  const isTest =
    process.env.NODE_ENV === "test" || process.execArgv.includes("--test");
  return {
    host: process.env.REDIS_HOST ?? "127.0.0.1",
    port: Number(process.env.REDIS_PORT ?? 6379),
    password: process.env.REDIS_PASSWORD || undefined,
    maxRetriesPerRequest: null,
    connectTimeout: isTest
      ? 500
      : Number(process.env.REDIS_CONNECT_TIMEOUT_MS ?? 5000),
    lazyConnect: isTest,
    enableReadyCheck: !isTest,
    retryStrategy: isTest
      ? () => null
      : (times: number) => Math.min(times * 200, 3000),
    ...(process.env.REDIS_TLS === "true" ? { tls: {} } : {}),
  };
};
