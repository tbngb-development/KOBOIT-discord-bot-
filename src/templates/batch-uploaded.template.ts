import type { DiscordEmbed, DiscordEmbedField } from "../discord/embed.types";
import type { BatchUploadedEvent } from "../events/contracts/batch-uploaded";

/**
 * Renders ONLY the operational allow-list of fields from a validated event.
 * No phone numbers, CSV contents, recordings, or raw file URLs are available
 * here (the sensitive-data guard runs earlier in the pipeline).
 */
export function buildBatchUploadedEmbed(
  event: BatchUploadedEvent,
  dashboardUrl: string,
): DiscordEmbed {
  const { data } = event;
  const fields: DiscordEmbedField[] = [
    { name: "Tenant", value: `${data.tenantName} (\`${data.tenantId}\`)` },
    { name: "Campaign", value: `${data.campaignName} (\`${data.campaignId}\`)` },
    { name: "Batch", value: data.batchName },
    { name: "Batch ID", value: `\`${data.batchId}\`` },
    { name: "Status", value: data.status },
    { name: "Provider", value: data.provider },
  ];

  return {
    title: "📥 Batch uploaded",
    color: 0x3498db,
    url: dashboardUrl,
    timestamp: event.occurredAt,
    fields,
    footer: { text: "KOOI internal notification" },
  };
}
