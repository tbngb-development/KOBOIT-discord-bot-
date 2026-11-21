import { EventValidationError } from "../errors/app-error";
import type { DiscordEventEnvelope } from "./event-validator";
import {
  BATCH_COMPLETED_EVENT,
  batchCompletedEventSchema,
  type BatchCompletedEvent,
} from "./contracts/batch-completed";
import {
  BATCH_FAILED_EVENT,
  batchFailedEventSchema,
  type BatchFailedEvent,
} from "./contracts/batch-failed";
import {
  CAMPAIGN_COMPLETED_EVENT,
  campaignCompletedEventSchema,
  type CampaignCompletedEvent,
} from "./contracts/campaign-completed";
import {
  CAMPAIGN_CREATED_EVENT,
  campaignCreatedEventSchema,
  type CampaignCreatedEvent,
} from "./contracts/campaign-created";
import {
  BATCH_UPLOADED_EVENT,
  batchUploadedEventSchema,
  type BatchUploadedEvent,
} from "./contracts/batch-uploaded";
import {
  PAYMENT_COMPLETED_EVENT,
  paymentCompletedEventSchema,
  type PaymentCompletedEvent,
} from "./contracts/payment-completed";
import {
  WALLET_LOW_BALANCE_EVENT,
  walletLowBalanceEventSchema,
  type WalletLowBalanceEvent,
} from "./contracts/wallet-low-balance";

export type KnownEvent =
  | PaymentCompletedEvent
  | BatchUploadedEvent
  | BatchCompletedEvent
  | BatchFailedEvent
  | CampaignCreatedEvent
  | CampaignCompletedEvent
  | WalletLowBalanceEvent;

export type ResolvedEvent =
  | { supported: true; event: KnownEvent }
  | { supported: false; eventType: string };

function validationMessage(
  eventType: string,
  issues: { path: PropertyKey[]; message: string }[],
): string {
  const fields = issues
    .map((issue) => issue.path.join(".") || "root")
    .join(", ");
  return `Invalid ${eventType} event: ${fields}`;
}

/**
 * Resolves a validated envelope into a typed event contract.
 * Unregistered event types are reported (not thrown) so the receiver can
 * acknowledge them without blocking the KOOI backend.
 */
export function resolveKnownEvent(envelope: DiscordEventEnvelope): ResolvedEvent {
  if (envelope.eventType === PAYMENT_COMPLETED_EVENT) {
    const result = paymentCompletedEventSchema.safeParse(envelope);
    if (!result.success) {
      throw new EventValidationError(
        validationMessage(PAYMENT_COMPLETED_EVENT, result.error.issues),
      );
    }
    return { supported: true, event: result.data };
  }

  if (envelope.eventType === BATCH_UPLOADED_EVENT) {
    const result = batchUploadedEventSchema.safeParse(envelope);
    if (!result.success) {
      throw new EventValidationError(
        validationMessage(BATCH_UPLOADED_EVENT, result.error.issues),
      );
    }
    return { supported: true, event: result.data };
  }

  if (envelope.eventType === BATCH_COMPLETED_EVENT) {
    const result = batchCompletedEventSchema.safeParse(envelope);
    if (!result.success) {
      throw new EventValidationError(
        validationMessage(BATCH_COMPLETED_EVENT, result.error.issues),
      );
    }
    return { supported: true, event: result.data };
  }

  if (envelope.eventType === BATCH_FAILED_EVENT) {
    const result = batchFailedEventSchema.safeParse(envelope);
    if (!result.success) {
      throw new EventValidationError(
        validationMessage(BATCH_FAILED_EVENT, result.error.issues),
      );
    }
    return { supported: true, event: result.data };
  }

  if (envelope.eventType === CAMPAIGN_CREATED_EVENT) {
    const result = campaignCreatedEventSchema.safeParse(envelope);
    if (!result.success) {
      throw new EventValidationError(
        validationMessage(CAMPAIGN_CREATED_EVENT, result.error.issues),
      );
    }
    return { supported: true, event: result.data };
  }

  if (envelope.eventType === CAMPAIGN_COMPLETED_EVENT) {
    const result = campaignCompletedEventSchema.safeParse(envelope);
    if (!result.success) {
      throw new EventValidationError(
        validationMessage(CAMPAIGN_COMPLETED_EVENT, result.error.issues),
      );
    }
    return { supported: true, event: result.data };
  }

  if (envelope.eventType === WALLET_LOW_BALANCE_EVENT) {
    const result = walletLowBalanceEventSchema.safeParse(envelope);
    if (!result.success) {
      throw new EventValidationError(
        validationMessage(WALLET_LOW_BALANCE_EVENT, result.error.issues),
      );
    }
    return { supported: true, event: result.data };
  }

  return { supported: false, eventType: envelope.eventType };
}
