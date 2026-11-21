import { z } from "zod";
import { baseEnvelopeSchema } from "../event-validator";

export const CAMPAIGN_COMPLETED_EVENT = "campaign.completed" as const;

/** Allow-listed final campaign counters — no contact data or identifiers beyond IDs. */
export const campaignCompletedDataSchema = z.object({
  tenantName: z.string().min(1),
  tenantId: z.string().min(1),
  campaignId: z.string().min(1),
  campaignName: z.string().min(1),
  provider: z.enum(["BOLNA", "SARVAM"]),
  totalLeads: z.number().int().nonnegative(),
  calledLeads: z.number().int().nonnegative(),
  completedLeads: z.number().int().nonnegative(),
  failedLeads: z.number().int().nonnegative(),
  dashboardPath: z.string().startsWith("/"),
});

export const campaignCompletedEventSchema = baseEnvelopeSchema.extend({
  eventType: z.literal(CAMPAIGN_COMPLETED_EVENT),
  eventVersion: z.literal(1),
  data: campaignCompletedDataSchema,
});

export type CampaignCompletedEvent = z.infer<typeof campaignCompletedEventSchema>;
