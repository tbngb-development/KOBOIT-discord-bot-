import { z } from "zod";
import { baseEnvelopeSchema } from "../event-validator";

export const CAMPAIGN_CREATED_EVENT = "campaign.created" as const;

/** Allow-listed operational fields only; no contact data or raw file URLs. */
export const campaignCreatedDataSchema = z.object({
  tenantName: z.string().min(1),
  tenantId: z.string().min(1),
  campaignId: z.string().min(1),
  campaignName: z.string().min(1),
  provider: z.enum(["BOLNA", "SARVAM"]),
  status: z.literal("DRAFT"),
  totalLeads: z.number().int().nonnegative(),
  dashboardPath: z.string().startsWith("/"),
});

export const campaignCreatedEventSchema = baseEnvelopeSchema.extend({
  eventType: z.literal(CAMPAIGN_CREATED_EVENT),
  eventVersion: z.literal(1),
  data: campaignCreatedDataSchema,
});

export type CampaignCreatedEvent = z.infer<typeof campaignCreatedEventSchema>;
