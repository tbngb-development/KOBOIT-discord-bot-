import dotenv from "dotenv";
import {
  ENVIRONMENTS,
  isKooiEnvironment,
  type KooiEnvironment,
} from "../events/environment";

dotenv.config();

export interface AppConfig {
  port: number;
  nodeEnv: string;
  isDev: boolean;
  /** Deployment label rendered on every Discord embed. */
  environment: KooiEnvironment;
  logLevel: string;
  serviceName: string;
  version: string;
  frontendUrl: string;
  redis: {
    url: string;
    prefix: string;
  };
  eventDedupeTtlMs: number;
  discord: {
    botToken: string;
    clientId: string;
    guildId: string;
    channels: {
      payments: string;
      campaigns: string;
      batches: string;
      system: string;
    };
    roles: {
      admin?: string;
      developer?: string;
    };
  };
  webhook: {
    secret: string;
    timestampSkewMs: number;
  };
}

const SERVICE_NAME = "kooi-discord-notification-service";
const VERSION = "0.1.0";

type EnvSource = Record<string, string | undefined>;

function requireEnv(source: EnvSource, key: string): string {
  const value = source[key];
  if (!value || value.trim() === "") {
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return value;
}

function optionalEnv(source: EnvSource, key: string): string | undefined {
  const value = source[key];
  return value && value.trim() !== "" ? value : undefined;
}

function positiveIntEnv(source: EnvSource, key: string, fallback: number): number {
  const raw = source[key];
  if (raw === undefined || raw.trim() === "") return fallback;

  const value = Number(raw);
  if (!Number.isInteger(value) || value <= 0) {
    throw new Error(`Invalid ${key}: expected a positive integer`);
  }
  return value;
}

/**
 * Resolves the deployment label.
 *
 * `APP_ENV` wins when set and must be one of the known values (fail fast on
 * operator error). Otherwise `NODE_ENV` seeds the label so existing deployments
 * keep working, defaulting to `development`.
 */
function resolveEnvironment(
  source: EnvSource,
  nodeEnv: string,
): KooiEnvironment {
  const raw = optionalEnv(source, "APP_ENV");
  if (raw !== undefined) {
    if (!isKooiEnvironment(raw)) {
      throw new Error(
        `Invalid APP_ENV: expected one of ${ENVIRONMENTS.join(", ")}`,
      );
    }
    return raw;
  }

  return isKooiEnvironment(nodeEnv) ? nodeEnv : "development";
}

/**
 * Loads and validates all runtime configuration.
 * Kept as a pure function of `source` so it can be tested without mutating
 * process.env, while defaulting to the real process environment at startup.
 */
export function loadConfig(source: EnvSource = process.env): AppConfig {
  const nodeEnv = optionalEnv(source, "NODE_ENV") ?? "development";
  const isDev = nodeEnv === "development";

  return {
    port: positiveIntEnv(source, "PORT", 3005),
    nodeEnv,
    isDev,
    environment: resolveEnvironment(source, nodeEnv),
    logLevel: optionalEnv(source, "LOG_LEVEL") ?? (isDev ? "debug" : "info"),
    serviceName: SERVICE_NAME,
    version: VERSION,
    frontendUrl: optionalEnv(source, "FRONTEND_URL") ?? "http://localhost:3001",
    redis: {
      url: optionalEnv(source, "REDIS_URL") ?? "redis://localhost:6379",
      prefix: optionalEnv(source, "REDIS_PREFIX") ?? "{discord}",
    },
    eventDedupeTtlMs: positiveIntEnv(source, "EVENT_DEDUPE_TTL_MS", 3_600_000),
    discord: {
      botToken: requireEnv(source, "DISCORD_BOT_TOKEN"),
      clientId: requireEnv(source, "DISCORD_CLIENT_ID"),
      guildId: requireEnv(source, "DISCORD_GUILD_ID"),
      channels: {
        payments: requireEnv(source, "DISCORD_CHANNEL_PAYMENTS"),
        campaigns: requireEnv(source, "DISCORD_CHANNEL_CAMPAIGNS"),
        batches: requireEnv(source, "DISCORD_CHANNEL_BATCHES"),
        system: requireEnv(source, "DISCORD_CHANNEL_SYSTEM"),
      },
      roles: {
        admin: optionalEnv(source, "DISCORD_ROLE_ADMIN"),
        developer: optionalEnv(source, "DISCORD_ROLE_DEVELOPER"),
      },
    },
    webhook: {
      secret: requireEnv(source, "KOOI_WEBHOOK_SECRET"),
      timestampSkewMs: positiveIntEnv(source, "WEBHOOK_TIMESTAMP_SKEW_MS", 300_000),
    },
  };
}
