import type { DiscordEmbed, DiscordEmbedField } from "../discord/embed.types";
import type { CampaignCreatedEvent } from "../events/contracts/campaign-created";

/** Renders only allow-listed creation metadata — never contact data. */
export function buildCampaignCreatedEmbed(
  event: CampaignCreatedEvent,
  dashboardUrl: string,
): DiscordEmbed {
  const { data } = event;
  const fields: DiscordEmbedField[] = [
    { name: "Tenant", value: `${data.tenantName} (\`${data.tenantId}\`)` },
    { name: "Campaign", value: data.campaignName },
    { name: "Campaign ID", value: `\`${data.campaignId}\`` },
    { name: "Provider", value: data.provider },
    { name: "Contacts", value: `${data.totalLeads} total` },
    { name: "Status", value: data.status },
  ];

  return {
    title: "🆕 Campaign created",
    color: 0x3498db,
    url: dashboardUrl,
    timestamp: event.occurredAt,
    fields,
    footer: { text: "KOOI internal notification" },
  };
}
