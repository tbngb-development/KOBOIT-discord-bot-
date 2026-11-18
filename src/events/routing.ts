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

/** Maps an event type to the configured roles that should receive a real ping. */
export function resolveMentionRoles(
  config: AppConfig,
  eventType: string,
): string[] {
  const { admin, developer } = config.discord.roles;
  let candidates: Array<string | undefined> = [];

  if (eventType.startsWith("payment.") || eventType.startsWith("wallet.")) {
    candidates = [admin];
  } else if (
    eventType.startsWith("batch.") ||
    eventType.startsWith("campaign.")
  ) {
    candidates = [developer];
  } else if (eventType.startsWith("system.")) {
    candidates = [admin, developer];
  }

  return [
    ...new Set(
      candidates
        .filter((id): id is string => Boolean(id?.trim()))
        .map((id) => id.trim()),
    ),
  ];
}

/** KOOI sends relative paths; Discord-specific base URL is service config. */
export function composeDashboardUrl(frontendUrl: string, dashboardPath: string): string {
  return new URL(dashboardPath, frontendUrl).toString();
}
