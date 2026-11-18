import { beforeEach, describe, expect, it, vi } from "vitest";
import { GatewayIntentBits } from "discord.js";
import type { Logger } from "../../src/logging/logger";
import { silentLogger } from "../helpers";

const mocks = vi.hoisted(() => ({
  Client: vi.fn(),
  on: vi.fn(),
  login: vi.fn(),
  destroy: vi.fn(),
  isReady: vi.fn(),
  fetch: vi.fn(),
}));

vi.mock("discord.js", () => ({
  Client: mocks.Client,
  Events: { ClientReady: "clientReady", Error: "error" },
  GatewayIntentBits: {
    Guilds: 1,
    GuildMembers: 2,
    GuildBans: 4,
    GuildMessages: 8,
    MessageContent: 16,
    GuildMessageReactions: 32,
  },
}));

import { DiscordJsGateway } from "../../src/discord/discord-client";

describe("Discord bot least privilege", () => {
  let logger: Logger;

  beforeEach(() => {
    vi.clearAllMocks();
    logger = {
      ...silentLogger,
      info: vi.fn(),
      error: vi.fn(),
    };
    mocks.Client.mockImplementation(function () {
      return {
        on: mocks.on,
        login: mocks.login.mockResolvedValue(undefined),
        destroy: mocks.destroy.mockResolvedValue(undefined),
        isReady: mocks.isReady.mockReturnValue(true),
        channels: { fetch: mocks.fetch },
      };
    });
  });

  it("opens only the non-privileged Guilds gateway intent", () => {
    new DiscordJsGateway("secret-bot-token", logger);

    expect(mocks.Client).toHaveBeenCalledWith({
      intents: [GatewayIntentBits.Guilds],
    });
    const options = mocks.Client.mock.calls[0][0] as { intents: number[] };
    expect(options.intents).not.toContain(GatewayIntentBits.GuildMembers);
    expect(options.intents).not.toContain(GatewayIntentBits.MessageContent);
    expect(options.intents).not.toContain(GatewayIntentBits.GuildMessages);
  });

  it("logs in without writing the bot token to logs", async () => {
    const gateway = new DiscordJsGateway("secret-bot-token", logger);

    await gateway.login();

    expect(mocks.login).toHaveBeenCalledWith("secret-bot-token");
    expect(JSON.stringify(vi.mocked(logger.info).mock.calls)).not.toContain(
      "secret-bot-token",
    );
    expect(JSON.stringify(vi.mocked(logger.error).mock.calls)).not.toContain(
      "secret-bot-token",
    );
  });
});
