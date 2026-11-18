import { z } from "zod";
import { baseEnvelopeSchema } from "../event-validator";

export const BATCH_FAILED_EVENT = "batch.failed" as const;

/** Failure summary is user-friendly text; technical details stay in backend logs. */
export const batchFailedDataSchema = z.object({
  tenantName: z.string().min(1),
  tenantId: z.string().min(1),
  campaignId: z.string().min(1),
  campaignName: z.string().min(1),
  batchId: z.string().min(1),
  batchName: z.string().min(1),
  provider: z.enum(["BOLNA", "SARVAM"]),
  failureReason: z.string().min(1),
  dashboardPath: z.string().startsWith("/"),
});

export const batchFailedEventSchema = baseEnvelopeSchema.extend({
  eventType: z.literal(BATCH_FAILED_EVENT),
  eventVersion: z.literal(1),
  data: batchFailedDataSchema,
});

export type BatchFailedEvent = z.infer<typeof batchFailedEventSchema>;
