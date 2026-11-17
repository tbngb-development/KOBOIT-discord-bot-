import winston from "winston";
import type { AppConfig } from "../config/env";

/** Minimal logging contract shared by every component (easy to fake in tests). */
export interface Logger {
  info(message: string, meta?: Record<string, unknown>): void;
  warn(message: string, meta?: Record<string, unknown>): void;
  error(message: string, meta?: Record<string, unknown>): void;
  debug(message: string, meta?: Record<string, unknown>): void;
}

export function createLogger(
  config: Pick<AppConfig, "logLevel" | "serviceName" | "version" | "nodeEnv">,
): Logger {
  return winston.createLogger({
    level: config.logLevel,
    defaultMeta: {
      service: config.serviceName,
      version: config.version,
      env: config.nodeEnv,
    },
    format: winston.format.combine(
      winston.format.timestamp(),
      winston.format.errors({ stack: true }),
      winston.format.json(),
    ),
    transports: [new winston.transports.Console()],
  });
}
