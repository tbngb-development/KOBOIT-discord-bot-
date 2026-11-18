import type { DiscordEmbed, DiscordEmbedField } from "../discord/embed.types";
import type { BatchCompletedEvent } from "../events/contracts/batch-completed";

/** Renders only the allow-listed processing counters — never contact data. */
export function buildBatchCompletedEmbed(
  event: BatchCompletedEvent,
  dashboardUrl: string,
): DiscordEmbed {
  const { data } = event;
  const fields: DiscordEmbedField[] = [
    { name: "Tenant", value: `${data.tenantName} (\`${data.tenantId}\`)` },
    { name: "Campaign", value: `${data.campaignName} (\`${data.campaignId}\`)` },
    { name: "Batch", value: data.batchName },
    { name: "Batch ID", value: `\`${data.batchId}\`` },
    { name: "Provider", value: data.provider },
    {
      name: "Contacts",
      value: `${data.totalLeads} total · ${data.validLeads} valid · ${data.invalidLeads} invalid`,
    },
    { name: "Final status", value: data.finalStatus },
  ];

  return {
    title: "✅ Batch processed",
    color: 0x2ecc71,
    url: dashboardUrl,
    timestamp: event.occurredAt,
    fields,
    footer: { text: "KOOI internal notification" },
  };
}
