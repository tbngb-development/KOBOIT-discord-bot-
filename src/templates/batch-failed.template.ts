import type { DiscordEmbed, DiscordEmbedField } from "../discord/embed.types";
import type { BatchFailedEvent } from "../events/contracts/batch-failed";

/** Renders the user-friendly failure summary only; technical detail stays in backend logs. */
export function buildBatchFailedEmbed(
  event: BatchFailedEvent,
  dashboardUrl: string,
): DiscordEmbed {
  const { data } = event;
  const fields: DiscordEmbedField[] = [
    { name: "Tenant", value: `${data.tenantName} (\`${data.tenantId}\`)` },
    { name: "Campaign", value: `${data.campaignName} (\`${data.campaignId}\`)` },
    { name: "Batch", value: data.batchName },
    { name: "Batch ID", value: `\`${data.batchId}\`` },
    { name: "Provider", value: data.provider },
    { name: "Reason", value: data.failureReason },
  ];

  return {
    title: "❌ Batch processing failed",
    color: 0xe74c3c,
    url: dashboardUrl,
    timestamp: event.occurredAt,
    fields,
    footer: { text: "KOOI internal notification" },
  };
}
