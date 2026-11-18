import type { DiscordEmbed } from "./embed.types";
import { environmentLabel, type KooiEnvironment } from "../events/environment";

const DEFAULT_FOOTER = "KOOI internal notification";

/**
 * Appends the deployment environment to an embed footer, e.g.
 * `KOOI internal notification • STAGING`.
 *
 * Applied centrally after template rendering so every notification (and the
 * delivery-failure alert) carries the same label without touching templates.
 */
export function applyEnvironmentBadge(
  embed: DiscordEmbed,
  environment: KooiEnvironment,
): DiscordEmbed {
  const suffix = `• ${environmentLabel(environment)}`;
  const footer = embed.footer?.text ?? DEFAULT_FOOTER;

  if (footer.includes(suffix)) return embed;

  return { ...embed, footer: { text: `${footer} ${suffix}` } };
}
