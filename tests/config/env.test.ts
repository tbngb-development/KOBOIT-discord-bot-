import { describe, it, expect } from "vitest";
import { loadConfig } from "../../src/config/env";

const validEnv: Record<string, string | undefined> = {
  DISCORD_BOT_TOKEN: "bot-token",
  DISCORD_CLIENT_ID: "client-id",
  DISCORD_GUILD_ID: "1548304381080772660",
  DISCORD_CHANNEL_PAYMENTS: "1572258340875010118",
  DISCORD_CHANNEL_CAMPAIGNS: "1572258363427790948",
  DISCORD_CHANNEL_BATCHES: "1572258390854467704",
  DISCORD_CHANNEL_SYSTEM: "1572258432378208407",
  KOOI_WEBHOOK_SECRET: "a-very-long-random-secret",
};

describe("loadConfig", () => {
  it("loads all required values and sensible defaults", () => {
    const config = loadConfig(validEnv);

    expect(config.port).toBe(3005);
    expect(config.nodeEnv).toBe("development");
    expect(config.isDev).toBe(true);
    expect(config.environment).toBe("development");
    expect(config.logLevel).toBe("debug");
    expect(config.serviceName).toBe("kooi-discord-notification-service");
    expect(config.version).toBe("0.1.0");
    expect(config.frontendUrl).toBe("http://localhost:3001");
    expect(config.webhook.secret).toBe("a-very-long-random-secret");
    expect(config.webhook.timestampSkewMs).toBe(300_000);
    expect(config.redis.url).toBe("redis://localhost:6379");
    expect(config.redis.prefix).toBe("{discord}");
    expect(config.eventDedupeTtlMs).toBe(3_600_000);
    expect(config.discord.guildId).toBe("1548304381080772660");
    expect(config.discord.channels.payments).toBe("1572258340875010118");
    expect(config.discord.channels.system).toBe("1572258432378208407");
  });

  it("applies overrides for port, skew, redis, dedupe and frontend URL", () => {
    const config = loadConfig({
      ...validEnv,
      PORT: "4100",
      NODE_ENV: "production",
      LOG_LEVEL: "warn",
      WEBHOOK_TIMESTAMP_SKEW_MS: "60000",
      REDIS_URL: "redis://redis.internal:6380/2",
      REDIS_PREFIX: "{discord-test}",
      EVENT_DEDUPE_TTL_MS: "120000",
      FRONTEND_URL: "https://app.kooi.in",
    });

    expect(config.port).toBe(4100);
    expect(config.nodeEnv).toBe("production");
    expect(config.isDev).toBe(false);
    expect(config.environment).toBe("production");
    expect(config.logLevel).toBe("warn");
    expect(config.webhook.timestampSkewMs).toBe(60_000);
    expect(config.redis.url).toBe("redis://redis.internal:6380/2");
    expect(config.redis.prefix).toBe("{discord-test}");
    expect(config.eventDedupeTtlMs).toBe(120_000);
    expect(config.frontendUrl).toBe("https://app.kooi.in");
  });

  it("reads optional role IDs", () => {
    const config = loadConfig({
      ...validEnv,
      DISCORD_ROLE_ADMIN: "admin-role",
      DISCORD_ROLE_DEVELOPER: "dev-role",
    });

    expect(config.discord.roles.admin).toBe("admin-role");
    expect(config.discord.roles.developer).toBe("dev-role");
  });

  it("rejects a missing webhook secret", () => {
    const { KOOI_WEBHOOK_SECRET: _secret, ...env } = validEnv;
    expect(() => loadConfig(env)).toThrow(/KOOI_WEBHOOK_SECRET/);
  });

  it("rejects a missing discord bot token", () => {
    const { DISCORD_BOT_TOKEN: _token, ...env } = validEnv;
    expect(() => loadConfig(env)).toThrow(/DISCORD_BOT_TOKEN/);
  });

  it("rejects a missing channel id", () => {
    const { DISCORD_CHANNEL_SYSTEM: _channel, ...env } = validEnv;
    expect(() => loadConfig(env)).toThrow(/DISCORD_CHANNEL_SYSTEM/);
  });

  it("rejects a non-numeric PORT", () => {
    expect(() => loadConfig({ ...validEnv, PORT: "not-a-number" })).toThrow(
      /PORT/,
    );
  });

  it("rejects a non-numeric timestamp skew", () => {
    expect(() =>
      loadConfig({ ...validEnv, WEBHOOK_TIMESTAMP_SKEW_MS: "abc" }),
    ).toThrow(/WEBHOOK_TIMESTAMP_SKEW_MS/);
  });

  it("rejects a non-numeric dedupe TTL", () => {
    expect(() => loadConfig({ ...validEnv, EVENT_DEDUPE_TTL_MS: "abc" })).toThrow(
      /EVENT_DEDUPE_TTL_MS/,
    );
  });

  it("prefers APP_ENV for the environment label", () => {
    const config = loadConfig({
      ...validEnv,
      NODE_ENV: "production",
      APP_ENV: "local-dev",
    });

    expect(config.environment).toBe("local-dev");
  });

  it("rejects an unknown APP_ENV value", () => {
    expect(() => loadConfig({ ...validEnv, APP_ENV: "qa" })).toThrow(
      /Invalid APP_ENV/,
    );
  });
});
