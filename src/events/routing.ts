import type { AppConfig } from "../config/env";

export function resolveChannelId(
  config: AppConfig,
  eventType: string,
): string | undefined {
  if (eventType.startsWith("payment.") || eventType.startsWith("wallet.")) {
    return config.discord.channels.payments;
  }
  if (eventType.startsWith("campaign.")) {
    return config.discord.channels.campaigns;
  }
  if (eventType.startsWith("batch.")) {
    return config.discord.channels.batches;
  }
  if (eventType.startsWith("system.")) {
    return config.discord.channels.system;
  }
  return undefined;
}

/** KOOI sends relative paths; Discord-specific base URL is service config. */
export function composeDashboardUrl(frontendUrl: string, dashboardPath: string): string {
  return new URL(dashboardPath, frontendUrl).toString();
}
