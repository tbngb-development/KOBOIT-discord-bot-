import express, { type Express } from "express";
import helmet from "helmet";
import type { AppConfig } from "./config/env";
import type { DiscordGateway } from "./discord/discord-client";
import type { EventSink } from "./events/event-validator";
import { createWebhookRouter } from "./events/webhook.routes";
import { createHealthRouter } from "./health/health.routes";
import { errorHandler } from "./middleware/error-handler";
import type { Logger } from "./logging/logger";

export interface AppDependencies {
  config: AppConfig;
  logger: Logger;
  discord: DiscordGateway;
  eventSink: EventSink;
}

export function createApp(deps: AppDependencies): Express {
  const app = express();
  app.disable("x-powered-by");
  app.use(helmet());

  app.use(
    "/health",
    createHealthRouter({
      serviceName: deps.config.serviceName,
      version: deps.config.version,
      isReady: () => deps.discord.isReady(),
    }),
  );

  app.use(
    express.json({
      limit: "256kb",
      verify: (req, _res, buf) => {
        (req as express.Request & { rawBody?: Buffer }).rawBody = Buffer.from(buf);
      },
    }),
  );

  app.use(
    "/api/v1",
    createWebhookRouter({
      config: deps.config,
      logger: deps.logger,
      eventSink: deps.eventSink,
    }),
  );

  app.use(errorHandler);
  return app;
}
