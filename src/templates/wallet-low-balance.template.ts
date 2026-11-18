import type { DiscordEmbed, DiscordEmbedField } from "../discord/embed.types";
import type { WalletLowBalanceEvent } from "../events/contracts/wallet-low-balance";

/** KOOI stores money as integer paisa; Discord shows a formatted string. */
function formatPaisa(amountPaisa: number): string {
  return `₹${(amountPaisa / 100).toFixed(2)}`;
}

export function buildWalletLowBalanceEmbed(
  event: WalletLowBalanceEvent,
  dashboardUrl: string,
): DiscordEmbed {
  const { data } = event;
  const fields: DiscordEmbedField[] = [
    { name: "Tenant", value: `${data.tenantName} (\`${data.tenantId}\`)` },
    { name: "Available balance", value: formatPaisa(data.balancePaisa) },
    { name: "Active plan threshold", value: formatPaisa(data.thresholdPaisa) },
  ];

  return {
    title: "⚠️ Low wallet balance",
    color: 0xf39c12,
    url: dashboardUrl,
    timestamp: event.occurredAt,
    fields,
    footer: { text: "KOOI internal notification" },
  };
}
