import type { DiscordEmbed, DiscordEmbedField } from "../discord/embed.types";
import type { CampaignCompletedEvent } from "../events/contracts/campaign-completed";

/** Renders only allow-listed final counters — never contact data. */
export function buildCampaignCompletedEmbed(
  event: CampaignCompletedEvent,
  dashboardUrl: string,
): DiscordEmbed {
  const { data } = event;
  const fields: DiscordEmbedField[] = [
    { name: "Tenant", value: `${data.tenantName} (\`${data.tenantId}\`)` },
    { name: "Campaign", value: data.campaignName },
    { name: "Campaign ID", value: `\`${data.campaignId}\`` },
    { name: "Provider", value: data.provider },
    {
      name: "Contacts",
      value: `${data.totalLeads} total · ${data.calledLeads} called · ${data.completedLeads} completed · ${data.failedLeads} failed`,
    },
  ];

  return {
    title: "✅ Campaign completed",
    color: 0x2ecc71,
    url: dashboardUrl,
    timestamp: event.occurredAt,
    fields,
    footer: { text: "KOOI internal notification" },
  };
}
