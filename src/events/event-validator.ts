import { z } from "zod";
import { EventValidationError } from "../errors/app-error";

/**
 * Generic versioned envelope validation. Concrete per-event contracts live in
 * `./contracts` and are resolved by `./event-contracts` after this step.
 */
export const baseEnvelopeSchema = z.object({
  eventId: z.string().min(1),
  eventType: z.string().min(1),
  eventVersion: z.number().int().positive(),
  occurredAt: z.string().refine((value) => !Number.isNaN(Date.parse(value)), {
    message: "must be an ISO-8601 timestamp",
  }),
  tenantId: z.string().min(1),
  actorId: z.string().min(1).optional(),
  source: z.string().min(1),
  /**
   * Declared as a plain optional string so unknown labels fall back to the
   * service environment at render time rather than rejecting the event.
   */
  environment: z.string().min(1).optional(),
  data: z.record(z.string(), z.unknown()),
});

export type DiscordEventEnvelope = z.infer<typeof baseEnvelopeSchema>;

export type EventSink = (event: DiscordEventEnvelope) => Promise<void>;

export function validateEventEnvelope(input: unknown): DiscordEventEnvelope {
  const result = baseEnvelopeSchema.safeParse(input);
  if (!result.success) {
    const fields = result.error.issues
      .map((issue) => issue.path.join(".") || "root")
      .join(", ");
    throw new EventValidationError(`Invalid event envelope: ${fields}`);
  }
  return result.data;
}
