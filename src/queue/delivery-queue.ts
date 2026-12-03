import type { ConnectionOptions } from "node:tls";
import { Queue, Worker } from "bullmq";
import type { AppConfig } from "../config/env";
import type { DiscordEmbed } from "../discord/embed.types";
import type { DiscordGateway } from "../discord/discord-client";
import { applyEnvironmentBadge } from "../discord/embed-environment";
import { normalizeEnvironment, type KooiEnvironment } from "../events/environment";
import { resolveMentionRoles } from "../events/routing";
import type { Logger } from "../logging/logger";

/** Redis is job transport ONLY — no delivery-status keys, no result records. */
export const DELIVERY_QUEUE_NAME = "discord-delivery";
export const MAX_DELIVERY_ATTEMPTS = 5;

export interface DeliveryJobData {
  eventId: string;
  eventType: string;
  channelId: string;
  embed: DiscordEmbed;
  mentionRoles: string[];
  /** Optional so jobs queued before this field existed still deliver. */
  environment?: KooiEnvironment;
}

export type DeliveryProcessor = (
  data: DeliveryJobData,
  attempt: number,
) => Promise<void>;

export interface DeliveryProducer {
  enqueue(data: DeliveryJobData): Promise<void>;
  close(): Promise<void>;
}

export interface RedisConnectionConfig {
  host: string;
  port: number;
  username?: string;
  password?: string;
  db: number;
  tls?: ConnectionOptions;
}

/**
 * Converts a redis:// or rediss:// URL into the object shape BullMQ/ioredis
 * expects. TLS and ACL usernames must be preserved: dropping them makes a
 * Upstash/Redis Cloud URL connect over plain TCP or authenticate as the wrong
 * user.
 */
export function parseRedisConnection(url: string): RedisConnectionConfig {
  const parsed = new URL(url);
  const dbSegment = parsed.pathname.replace(/^\//, "");

  return {
    host: parsed.hostname,
    port: parsed.port ? Number(parsed.port) : 6379,
    username: parsed.username ? decodeURIComponent(parsed.username) : undefined,
    password: parsed.password ? decodeURIComponent(parsed.password) : undefined,
    db: dbSegment ? Number(dbSegment) || 0 : 0,
    ...(parsed.protocol === "rediss:" ? { tls: {} } : {}),
  };
}

export function createDeliveryProcessor({
  gateway,
  logger,
}: {
  gateway: DiscordGateway;
  logger: Logger;
}): DeliveryProcessor {
  return async (data, attempt) => {
    // Throwing here lets BullMQ own retries — no manual status writing.
    const messageId = await gateway.sendEmbed(
      data.channelId,
      data.embed,
      data.mentionRoles,
    );
    logger.info("notification delivered", {
      eventId: data.eventId,
      eventType: data.eventType,
      channelId: data.channelId,
      messageId,
      attempt,
    });
  };
}

export type FailedJobHandler = (
  data: DeliveryJobData,
  attemptsMade: number,
  error: Error,
) => Promise<void>;

/** After the final attempt, log + post a system-channel alert. Never throws. */
export function createFailedJobHandler({
  gateway,
  logger,
  config,
  maxAttempts,
}: {
  gateway: DiscordGateway;
  logger: Logger;
  config: AppConfig;
  maxAttempts: number;
}): FailedJobHandler {
  return async (data, attemptsMade, error) => {
    if (attemptsMade < maxAttempts) return;

    logger.error("notification delivery exhausted retries", {
      eventId: data.eventId,
      channelId: data.channelId,
      attempts: attemptsMade,
      error: error.message,
    });

    const alert: DiscordEmbed = applyEnvironmentBadge(
      {
        title: "🚨 Notification Delivery failed",
        color: 0xe74c3c,
        timestamp: new Date().toISOString(),
        fields: [
          { name: "Event ID", value: data.eventId },
          { name: "Event type", value: data.eventType },
          { name: "Channel", value: data.channelId },
          { name: "Attempts", value: String(attemptsMade) },
          { name: "Error", value: error.message },
        ],
        footer: { text: "KOOI internal alert" },
      },
      normalizeEnvironment(data.environment, config.environment),
    );

    try {
      await gateway.sendEmbed(
        config.discord.channels.system,
        alert,
        resolveMentionRoles(config, "system.notification_delivery_failed"),
      );
    } catch (alertError) {
      // Alerting must never crash the worker.
      logger.error("failed to post delivery failure alert", {
        eventId: data.eventId,
        error:
          alertError instanceof Error ? alertError.message : String(alertError),
      });
    }
  };
}

export function createBullDeliveryProducer(
  config: AppConfig,
  logger: Logger,
): DeliveryProducer {
  const queue = new Queue<DeliveryJobData>(DELIVERY_QUEUE_NAME, {
    connection: parseRedisConnection(config.redis.url),
    prefix: config.redis.prefix,
    defaultJobOptions: {
      attempts: MAX_DELIVERY_ATTEMPTS,
      backoff: { type: "exponential", delay: 1000 },
      removeOnComplete: true,
      removeOnFail: true,
    },
  });

  return {
    async enqueue(data) {
      await queue.add("deliver", data);
      logger.debug("delivery job enqueued", {
        eventId: data.eventId,
        channelId: data.channelId,
      });
    },
    async close() {
      await queue.close();
    },
  };
}

export interface DeliveryWorkerHandle {
  close(): Promise<void>;
}

export function createDeliveryWorker(
  config: AppConfig,
  logger: Logger,
  processJob: DeliveryProcessor,
  onFailed: FailedJobHandler,
): DeliveryWorkerHandle {
  const worker = new Worker<DeliveryJobData>(
    DELIVERY_QUEUE_NAME,
    async (job) => {
      await processJob(job.data, job.attemptsMade + 1);
    },
    {
      connection: parseRedisConnection(config.redis.url),
      prefix: config.redis.prefix,
    },
  );

  worker.on("failed", (job, error) => {
    if (!job) return;
    void onFailed(job.data, job.attemptsMade, error);
  });

  worker.on("error", (error) => {
    logger.error("delivery worker error", { error: error.message });
  });

  return {
    async close() {
      await worker.close();
    },
  };
}
