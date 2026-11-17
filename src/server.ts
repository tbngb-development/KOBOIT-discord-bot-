import type { Server } from "node:http";
import { createApp } from "./app";
import { loadConfig } from "./config/env";
import { DiscordJsGateway } from "./discord/discord-client";
import type { EventSink } from "./events/event-validator";
import { createLogger } from "./logging/logger";
import { createShutdownHandler } from "./server/shutdown";

async function main(): Promise<void> {
  const config = loadConfig();
  const logger = createLogger(config);
  const discord = new DiscordJsGateway(config.discord.botToken, logger);

  // Phase 4 replaces this with the enqueue step. Keeping it as a sink seam
  // means the HTTP receiver is already decoupled from delivery.
  const eventSink: EventSink = async (event) => {
    logger.info("event received (delivery pipeline arrives in phase 4)", {
      eventId: event.eventId,
      eventType: event.eventType,
    });
  };

  const app = createApp({ config, logger, discord, eventSink });

  await discord.login();
  logger.info("discord gateway connected", { guildId: config.discord.guildId });

  const httpServer: Server = app.listen(config.port, () => {
    logger.info("http server listening", { port: config.port });
  });

  const shutdown = createShutdownHandler(logger, [
    {
      name: "http",
      close: () =>
        new Promise<void>((resolve, reject) => {
          httpServer.close((error) => (error ? reject(error) : resolve()));
        }),
    },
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
