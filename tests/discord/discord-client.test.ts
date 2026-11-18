import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  Client: vi.fn(),
  fetch: vi.fn(),
  send: vi.fn(),
}));

vi.mock("discord.js", () => ({
  Client: mocks.Client,
  Events: { ClientReady: "clientReady", Error: "error" },
  GatewayIntentBits: { Guilds: 1 },
}));

import { DiscordJsGateway } from "../../src/discord/discord-client";
import { silentLogger } from "../helpers";

const embed = { title: "💰 Payment received", color: 0x2ecc71 };

describe("DiscordJsGateway.sendEmbed", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.send.mockResolvedValue({ id: "message-1" });
    mocks.fetch.mockResolvedValue({
      isTextBased: () => true,
      send: mocks.send,
    });
    mocks.Client.mockImplementation(function () {
      return {
        channels: { fetch: mocks.fetch },
        on: vi.fn(),
        login: vi.fn(),
        destroy: vi.fn(),
        isReady: vi.fn(),
      };
    });
  });

  it("pings only the supplied roles", async () => {
    const gateway = new DiscordJsGateway("test-token", silentLogger);

    const messageId = await gateway.sendEmbed("channel-1", embed, [
      "admin-role",
      "developer-role",
    ]);

    expect(messageId).toBe("message-1");
    expect(mocks.fetch).toHaveBeenCalledWith("channel-1");
    expect(mocks.send).toHaveBeenCalledWith({
      content: "<@&admin-role> <@&developer-role>",
      embeds: [embed],
      allowedMentions: {
        parse: [],
        roles: ["admin-role", "developer-role"],
        repliedUser: false,
      },
    });
  });

  it("blocks every mention when no roles are supplied", async () => {
    const gateway = new DiscordJsGateway("test-token", silentLogger);

    await gateway.sendEmbed("channel-1", embed);

    expect(mocks.send).toHaveBeenCalledWith({
      embeds: [embed],
      allowedMentions: {
        parse: [],
        roles: [],
        repliedUser: false,
      },
    });
  });
});
