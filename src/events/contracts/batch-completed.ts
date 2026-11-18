import { z } from "zod";
import { baseEnvelopeSchema } from "../event-validator";

export const BATCH_COMPLETED_EVENT = "batch.completed" as const;

/** Allow-listed operational fields only; no contact data or raw file URLs. */
export const batchCompletedDataSchema = z.object({
  tenantName: z.string().min(1),
  tenantId: z.string().min(1),
  campaignId: z.string().min(1),
  campaignName: z.string().min(1),
  batchId: z.string().min(1),
  batchName: z.string().min(1),
  provider: z.enum(["BOLNA", "SARVAM"]),
  totalLeads: z.number().int().nonnegative(),
  validLeads: z.number().int().nonnegative(),
  invalidLeads: z.number().int().nonnegative(),
  finalStatus: z.enum(["CREATED", "RUNNING", "SCHEDULED", "PROCESSING"]),
  dashboardPath: z.string().startsWith("/"),
});

export const batchCompletedEventSchema = baseEnvelopeSchema.extend({
  eventType: z.literal(BATCH_COMPLETED_EVENT),
  eventVersion: z.literal(1),
  data: batchCompletedDataSchema,
});

export type BatchCompletedEvent = z.infer<typeof batchCompletedEventSchema>;
