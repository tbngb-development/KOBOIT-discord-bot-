import { describe, it, expect, vi } from "vitest";
import {
  createDeliveryProcessor,
  createFailedJobHandler,
  MAX_DELIVERY_ATTEMPTS,
  parseRedisConnection,
  type DeliveryJobData,
} from "../../src/queue/delivery-queue";
import { fakeGateway, makeConfig, silentLogger } from "../helpers";

const job: DeliveryJobData = {
  eventId: "payment.completed:recharge-1:success",
  eventType: "payment.completed",
  channelId: "payments-channel",
  embed: { title: "💰 Payment received", color: 0x2ecc71 },
  mentionRoles: ["admin-role"],
};

const alertConfig = makeConfig({
  discord: {
    ...makeConfig().discord,
    roles: { admin: "admin-role", developer: "developer-role" },
  },
});

describe("createDeliveryProcessor", () => {
  it("sends the embed to the routed channel and logs the message id", async () => {
    const sendEmbed = vi.fn().mockResolvedValue("discord-message-1");
    const info = vi.spyOn(silentLogger, "info");
    const processJob = createDeliveryProcessor({
      gateway: fakeGateway(true, sendEmbed),
      logger: silentLogger,
    });

    await processJob(job, 2);

    expect(sendEmbed).toHaveBeenCalledWith(
      job.channelId,
      job.embed,
      job.mentionRoles,
    );
    expect(info).toHaveBeenCalledWith(
      "notification delivered",
      expect.objectContaining({
        eventId: job.eventId,
        channelId: job.channelId,
        messageId: "discord-message-1",
        attempt: 2,
      }),
    );
  });

  it("propagates gateway failures so BullMQ can retry", async () => {
    const processJob = createDeliveryProcessor({
      gateway: fakeGateway(true, async () => {
        throw new Error("Discord unavailable");
      }),
      logger: silentLogger,
    });

    await expect(processJob(job, 1)).rejects.toThrow("Discord unavailable");
  });
});

describe("createFailedJobHandler", () => {
  it("does nothing before the final attempt", async () => {
    const sendEmbed = vi.fn().mockResolvedValue("msg");
    const handler = createFailedJobHandler({
      gateway: fakeGateway(true, sendEmbed),
      logger: silentLogger,
      config: makeConfig(),
      maxAttempts: MAX_DELIVERY_ATTEMPTS,
    });

    await handler(job, MAX_DELIVERY_ATTEMPTS - 1, new Error("temporary"));

    expect(sendEmbed).not.toHaveBeenCalled();
  });

  it("posts a system alert that pings both roles after the final attempt", async () => {
    const sendEmbed = vi.fn().mockResolvedValue("alert-msg");
    const handler = createFailedJobHandler({
      gateway: fakeGateway(true, sendEmbed),
      logger: silentLogger,
      config: alertConfig,
      maxAttempts: MAX_DELIVERY_ATTEMPTS,
    });

    await handler(job, MAX_DELIVERY_ATTEMPTS, new Error("rate limited"));

    expect(sendEmbed).toHaveBeenCalledTimes(1);
    const [channelId, alert, mentionRoles] = sendEmbed.mock.calls[0] as [
      string,
      { title: string; fields: { name: string; value: string }[] },
      string[],
    ];
    expect(channelId).toBe("system-channel");
    expect(mentionRoles).toEqual(["admin-role", "developer-role"]);
    expect(alert.title).toContain("Delivery failed");
    const fields = Object.fromEntries(alert.fields.map((field) => [field.name, field.value]));
    expect(fields["Event ID"]).toBe(job.eventId);
    expect(fields["Channel"]).toBe(job.channelId);
    expect(fields["Attempts"]).toBe(String(MAX_DELIVERY_ATTEMPTS));
    expect((alert as { footer?: { text: string } }).footer?.text).toContain(
      "• DEVELOPMENT",
    );
  });

  it("labels the failure alert with the failed job's environment", async () => {
    const sendEmbed = vi.fn().mockResolvedValue("alert-msg");
    const handler = createFailedJobHandler({
      gateway: fakeGateway(true, sendEmbed),
      logger: silentLogger,
      config: alertConfig,
      maxAttempts: MAX_DELIVERY_ATTEMPTS,
    });

    await handler(
      { ...job, environment: "staging" },
      MAX_DELIVERY_ATTEMPTS,
      new Error("rate limited"),
    );

    const [, alert] = sendEmbed.mock.calls[0] as [
      string,
      { footer?: { text: string } },
    ];
    expect(alert.footer?.text).toContain("• STAGING");
  });

  it("swallows alerting failures so the worker stays alive", async () => {
    const handler = createFailedJobHandler({
      gateway: fakeGateway(true, async () => {
        throw new Error("system channel unavailable");
      }),
      logger: silentLogger,
      config: makeConfig(),
      maxAttempts: MAX_DELIVERY_ATTEMPTS,
    });

    await expect(
      handler(job, MAX_DELIVERY_ATTEMPTS, new Error("original failure")),
    ).resolves.toBeUndefined();
  });
});

describe("parseRedisConnection", () => {
  it("parses host, port, password and db from a redis URL", () => {
    expect(parseRedisConnection("redis://:secret@redis.internal:6380/2")).toEqual({
      host: "redis.internal",
      port: 6380,
      password: "secret",
      db: 2,
    });
  });

  it("uses redis defaults when omitted", () => {
    expect(parseRedisConnection("redis://localhost:6379")).toEqual({
      host: "localhost",
      port: 6379,
      password: undefined,
      db: 0,
    });
  });

  it("preserves ACL username and enables TLS for rediss URLs", () => {
    expect(
      parseRedisConnection("rediss://appuser:p%40ss@redis.example.com:6380/1"),
    ).toEqual({
      host: "redis.example.com",
      port: 6380,
      username: "appuser",
      password: "p@ss",
      db: 1,
      tls: {},
    });
  });
});
