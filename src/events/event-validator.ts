import { z } from "zod";
import { EventValidationError } from "../errors/app-error";

/**
 * Phase 3 validates only the versioned envelope. Phase 4 replaces the `data`
 * record with a discriminated union of concrete event contracts and adds the
 * sensitive-field deny-list tests.
 */
const envelopeSchema = z.object({
  eventId: z.string().min(1),
  eventType: z.string().min(1),
  eventVersion: z.number().int().positive(),
  occurredAt: z.string().refine((value) => !Number.isNaN(Date.parse(value)), {
    message: "must be an ISO-8601 timestamp",
  }),
  tenantId: z.string().min(1),
  actorId: z.string().min(1).optional(),
  source: z.string().min(1),
  data: z.record(z.string(), z.unknown()),
});

export type KooiEventEnvelope = z.infer<typeof envelopeSchema>;

export type EventSink = (event: KooiEventEnvelope) => Promise<void>;

export function validateEventEnvelope(input: unknown): KooiEventEnvelope {
  const result = envelopeSchema.safeParse(input);
  if (!result.success) {
    const fields = result.error.issues
      .map((issue) => issue.path.join(".") || "root")
      .join(", ");
    throw new EventValidationError(`Invalid event envelope: ${fields}`);
  }
  return result.data;
}
