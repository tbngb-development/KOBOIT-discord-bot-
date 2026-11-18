import { Client, Events, GatewayIntentBits } from "discord.js";
import type { DiscordEmbed } from "./embed.types";
import type { Logger } from "../logging/logger";

/**
 * Small seam around discord.js so the HTTP layer and health checks can be
 * tested without opening a real gateway connection. No privileged intents.
 */
export interface DiscordGateway {
  login(): Promise<void>;
  destroy(): Promise<void>;
  isReady(): boolean;
  sendEmbed(
    channelId: string,
    embed: DiscordEmbed,
    mentionRoles?: string[],
  ): Promise<string>;
}

export class DiscordJsGateway implements DiscordGateway {
  private readonly client: Client;

  constructor(
    private readonly token: string,
    private readonly logger: Logger,
  ) {
    this.client = new Client({ intents: [GatewayIntentBits.Guilds] });

    this.client.on(Events.ClientReady, (readyClient) => {
      this.logger.info("discord gateway ready", {
        botUser: readyClient.user.tag,
        guildCount: readyClient.guilds.cache.size,
      });
    });

    this.client.on(Events.Error, (error: Error) => {
      this.logger.error("discord gateway error", { error: error.message });
    });
  }

  async login(): Promise<void> {
    await this.client.login(this.token);
  }

  async destroy(): Promise<void> {
    this.client.destroy();
  }

  isReady(): boolean {
    return this.client.isReady();
  }

  async sendEmbed(
    channelId: string,
    embed: DiscordEmbed,
    mentionRoles: string[] = [],
  ): Promise<string> {
    const channel = await this.client.channels.fetch(channelId);
    if (!channel || !channel.isTextBased() || !("send" in channel)) {
      throw new Error(`Channel ${channelId} is not a text channel`);
    }

    const content =
      mentionRoles.length > 0
        ? mentionRoles.map((roleId) => `<@&${roleId}>`).join(" ")
        : undefined;

    const message = await channel.send({
      ...(content ? { content } : {}),
      embeds: [embed],
      // parse: [] blocks @everyone/@here and any unlisted role mentioned in
      // embed text; only the explicit role IDs above can produce a ping.
      allowedMentions: {
        parse: [],
        roles: mentionRoles,
        repliedUser: false,
      },
    });
    return message.id;
  }
}
