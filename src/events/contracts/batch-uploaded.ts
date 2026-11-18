import { z } from "zod";
import { baseEnvelopeSchema } from "../event-validator";

export const BATCH_UPLOADED_EVENT = "batch.uploaded" as const;

/**
 * Allow-listed operational fields only. File contents, customer phone numbers,
 * and raw file URLs are deliberately absent — the sensitive-data deny-list
 * rejects them before this contract is parsed.
 */
export const batchUploadedDataSchema = z.object({
  tenantName: z.string().min(1),
  tenantId: z.string().min(1),
  campaignId: z.string().min(1),
  campaignName: z.string().min(1),
  batchId: z.string().min(1),
  batchName: z.string().min(1),
  status: z.literal("PROCESSING"),
  provider: z.enum(["BOLNA", "SARVAM"]),
  dashboardPath: z.string().startsWith("/"),
});

export const batchUploadedEventSchema = baseEnvelopeSchema.extend({
  eventType: z.literal(BATCH_UPLOADED_EVENT),
  eventVersion: z.literal(1),
  data: batchUploadedDataSchema,
});

export type BatchUploadedEvent = z.infer<typeof batchUploadedEventSchema>;
