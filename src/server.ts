import type { Server } from "node:http";
import { createApp } from "./app";
import { loadConfig } from "./config/env";
import { DiscordJsGateway } from "./discord/discord-client";
import type { EventSink } from "./events/event-validator";
import { createLogger } from "./logging/logger";
import {
  createBullDeliveryProducer,
  createDeliveryProcessor,
  createDeliveryWorker,
  createFailedJobHandler,
  MAX_DELIVERY_ATTEMPTS,
} from "./queue/delivery-queue";
import { createShutdownHandler } from "./server/shutdown";
import { createEventDeliveryPipeline } from "./services/event-delivery-pipeline";
import { createInMemoryIdempotencyGuard } from "./services/idempotency";

async function main(): Promise<void> {
  const config = loadConfig();
  const logger = createLogger(config);
  const discord = new DiscordJsGateway(config.discord.botToken, logger);

  const producer = createBullDeliveryProducer(config, logger);
  const worker = createDeliveryWorker(
    config,
    logger,
    createDeliveryProcessor({ gateway: discord, logger }),
    createFailedJobHandler({
      gateway: discord,
      logger,
      config,
      maxAttempts: MAX_DELIVERY_ATTEMPTS,
    }),
  );

  // The HTTP receiver stays decoupled from delivery via this typed seam.
  const eventSink: EventSink = createEventDeliveryPipeline({
    config,
    logger,
    producer,
    idempotency: createInMemoryIdempotencyGuard(config.eventDedupeTtlMs),
  });

  const app = createApp({ config, logger, discord, eventSink });

  await discord.login();
  logger.info("discord gateway connected", { guildId: config.discord.guildId });

  // Internal-only service: bind loopback so port 3005 is never exposed publicly.
  const HOST = "127.0.0.1";
  const httpServer: Server = app.listen(config.port, HOST, () => {
    logger.info("http server listening", { host: HOST, port: config.port });
  });

  const shutdown = createShutdownHandler(logger, [
    {
      name: "http",
      close: () =>
        new Promise<void>((resolve, reject) => {
          httpServer.close((error) => (error ? reject(error) : resolve()));
        }),
    },
    { name: "delivery-worker", close: () => worker.close() },
    { name: "delivery-producer", close: () => producer.close() },
    { name: "discord", close: () => discord.destroy() },
  ]);

  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.once(signal, () => {
      void shutdown().finally(() => process.exit(0));
    });
  }
}

main().catch((error: unknown) => {
  console.error("failed to start discord notification service", error);
  process.exit(1);
});
