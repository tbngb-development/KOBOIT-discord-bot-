import { EventValidationError } from "../errors/app-error";
import type { DiscordEventEnvelope } from "./event-validator";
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

export type KnownEvent = PaymentCompletedEvent | BatchUploadedEvent;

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

  return { supported: false, eventType: envelope.eventType };
}
