import { Client, Events, GatewayIntentBits } from "discord.js";
import type { Logger } from "../logging/logger";

/**
 * Small seam around discord.js so the HTTP layer and health checks can be
 * tested without opening a real gateway connection. No privileged intents.
 */
export interface DiscordGateway {
  login(): Promise<void>;
  destroy(): Promise<void>;
  isReady(): boolean;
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
}
