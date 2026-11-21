import type { AppConfig } from "../config/env";
import type { DiscordEmbed } from "../discord/embed.types";
import { applyEnvironmentBadge } from "../discord/embed-environment";
import { normalizeEnvironment } from "../events/environment";
import { resolveKnownEvent, type KnownEvent } from "../events/event-contracts";
import type { DiscordEventEnvelope } from "../events/event-validator";
import { assertNoSensitiveData } from "../events/sensitive-data";
import {
  composeDashboardUrl,
  resolveChannelId,
  resolveMentionRoles,
} from "../events/routing";
import type { DeliveryProducer } from "../queue/delivery-queue";
import type { Logger } from "../logging/logger";
import { buildBatchCompletedEmbed } from "../templates/batch-completed.template";
import { buildBatchFailedEmbed } from "../templates/batch-failed.template";
import { buildBatchUploadedEmbed } from "../templates/batch-uploaded.template";
import { buildCampaignCompletedEmbed } from "../templates/campaign-completed.template";
import { buildCampaignCreatedEmbed } from "../templates/campaign-created.template";
import { buildPaymentCompletedEmbed } from "../templates/payment-completed.template";
import { buildWalletLowBalanceEmbed } from "../templates/wallet-low-balance.template";
import type { IdempotencyGuard } from "./idempotency";

/** Selects the embed template for a typed event. */
function renderEmbed(typed: KnownEvent, dashboardUrl: string): DiscordEmbed {
  switch (typed.eventType) {
    case "payment.completed":
      return buildPaymentCompletedEmbed(typed, dashboardUrl);
    case "batch.uploaded":
      return buildBatchUploadedEmbed(typed, dashboardUrl);
    case "batch.completed":
      return buildBatchCompletedEmbed(typed, dashboardUrl);
    case "batch.failed":
      return buildBatchFailedEmbed(typed, dashboardUrl);
    case "campaign.created":
      return buildCampaignCreatedEmbed(typed, dashboardUrl);
    case "campaign.completed":
      return buildCampaignCompletedEmbed(typed, dashboardUrl);
    case "wallet.low_balance":
      return buildWalletLowBalanceEmbed(typed, dashboardUrl);
  }
}

export interface EventDeliveryPipelineDeps {
  config: AppConfig;
  logger: Logger;
  producer: DeliveryProducer;
  idempotency: IdempotencyGuard;
}

/**
 * Order matters:
 *   1. raw sensitive-data deny-list (before Zod strips unknown keys)
 *   2. typed contract resolution
 *   3. dedupe
 *   4. channel routing
 *   5. embed rendering
 *   6. enqueue
 *
 * Unsupported/future events are acknowledged (no enqueue) so the KOOI backend
 * is never blocked by this service knowing only a subset of event types.
 */
export function createEventDeliveryPipeline({
  config,
  logger,
  producer,
  idempotency,
}: EventDeliveryPipelineDeps) {
  return async function deliverEvent(event: DiscordEventEnvelope): Promise<void> {
    assertNoSensitiveData(event.data);

    const resolved = resolveKnownEvent(event);
    if (!resolved.supported) {
      logger.info("event type not registered for delivery", {
        eventId: event.eventId,
        eventType: resolved.eventType,
      });
      return;
    }

    if (idempotency.isDuplicate(event.eventId)) {
      logger.info("duplicate event skipped", { eventId: event.eventId });
      return;
    }

    const channelId = resolveChannelId(config, event.eventType);
    if (!channelId) {
      logger.warn("no channel mapped for event", {
        eventId: event.eventId,
        eventType: event.eventType,
      });
      return;
    }

    const typed = resolved.event;
    const environment = normalizeEnvironment(
      event.environment,
      config.environment,
    );
    const embed = applyEnvironmentBadge(
      renderEmbed(
        typed,
        composeDashboardUrl(config.frontendUrl, typed.data.dashboardPath),
      ),
      environment,
    );

    await producer.enqueue({
      eventId: event.eventId,
      eventType: event.eventType,
      channelId,
      embed,
      mentionRoles: resolveMentionRoles(config, event.eventType),
      environment,
    });
  };
}
