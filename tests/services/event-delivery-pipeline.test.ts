import { describe, it, expect, vi } from "vitest";
import { createEventDeliveryPipeline } from "../../src/services/event-delivery-pipeline";
import type { IdempotencyGuard } from "../../src/services/idempotency";
import type { DeliveryProducer } from "../../src/queue/delivery-queue";
import {
  fakeProducer,
  makeConfig,
  silentLogger,
  validBatchCompletedEvent,
  validBatchFailedEvent,
  validBatchUploadedEvent,
  validCampaignCompletedEvent,
  validCampaignCreatedEvent,
  validEvent,
  validWalletLowBalanceEvent,
} from "../helpers";

const roleConfig = makeConfig({
  discord: {
    ...makeConfig().discord,
    roles: { admin: "admin-role", developer: "developer-role" },
  },
});

function setup(overrides: {
  producer?: DeliveryProducer;
  guard?: IdempotencyGuard;
  config?: ReturnType<typeof makeConfig>;
} = {}) {
  const enqueue = vi.fn().mockResolvedValue(undefined);
  const producer: DeliveryProducer = overrides.producer ?? {
    enqueue,
    close: async () => {},
  };
  const guard: IdempotencyGuard = overrides.guard ?? {
    isDuplicate: vi.fn().mockReturnValue(false),
  };

  const pipeline = createEventDeliveryPipeline({
    config: overrides.config ?? roleConfig,
    logger: silentLogger,
    producer,
    idempotency: guard,
  });

  return { pipeline, producer, guard, enqueue };
}

describe("event delivery pipeline", () => {
  it("validates, routes, renders and enqueues a supported event", async () => {
    const { pipeline, enqueue } = setup();
    const event = validEvent();

    await pipeline(event);

    expect(enqueue).toHaveBeenCalledTimes(1);
    const job = enqueue.mock.calls[0][0];
    expect(job.eventId).toBe(event.eventId);
    expect(job.eventType).toBe("payment.completed");
    expect(job.channelId).toBe("payments-channel");
    expect(job.mentionRoles).toEqual(["admin-role"]);
    expect(job.embed.title).toContain("Payment");
    expect(job.embed.url).toBe("http://localhost:3001/billing");
  });

  it("routes batch.uploaded to the batches channel with a batch embed", async () => {
    const { pipeline, enqueue } = setup();
    const event = validBatchUploadedEvent();

    await pipeline(event);

    expect(enqueue).toHaveBeenCalledTimes(1);
    const job = enqueue.mock.calls[0][0];
    expect(job.eventId).toBe(event.eventId);
    expect(job.eventType).toBe("batch.uploaded");
    expect(job.channelId).toBe("batches-channel");
    expect(job.mentionRoles).toEqual(["developer-role"]);
    expect(job.embed.title).toContain("Batch");
    expect(job.embed.url).toBe(
      "http://localhost:3001/campaigns/camp-1/batches",
    );
  });

  it.each([
    [
      "batch.completed",
      validBatchCompletedEvent,
      "batches-channel",
      "http://localhost:3001/campaigns/camp-1/batches",
      ["developer-role"],
    ],
    [
      "batch.failed",
      validBatchFailedEvent,
      "batches-channel",
      "http://localhost:3001/campaigns/camp-1/batches",
      ["developer-role"],
    ],
    [
      "campaign.created",
      validCampaignCreatedEvent,
      "campaigns-channel",
      "http://localhost:3001/campaigns/camp-1",
      ["developer-role"],
    ],
    [
      "campaign.completed",
      validCampaignCompletedEvent,
      "campaigns-channel",
      "http://localhost:3001/campaigns/camp-1",
      ["developer-role"],
    ],
    [
      "wallet.low_balance",
      validWalletLowBalanceEvent,
      "payments-channel",
      "http://localhost:3001/billing",
      ["admin-role"],
    ],
  ])("routes %s to its channel with a rendered embed", async (
    _label,
    buildEvent,
    channelId,
    dashboardUrl,
    mentionRoles,
  ) => {
    const { pipeline, enqueue } = setup();
    const event = buildEvent();

    await pipeline(event);

    expect(enqueue).toHaveBeenCalledTimes(1);
    const job = enqueue.mock.calls[0][0];
    expect(job.eventType).toBe(event.eventType);
    expect(job.channelId).toBe(channelId);
    expect(job.mentionRoles).toEqual(mentionRoles);
    expect(job.embed.title).toEqual(expect.any(String));
    expect(job.embed.url).toBe(dashboardUrl);
  });

  it("enqueues without role pings when no roles are configured", async () => {
    const { pipeline, enqueue } = setup({ config: makeConfig() });

    await pipeline(validEvent());

    expect(enqueue).toHaveBeenCalledTimes(1);
    expect(enqueue.mock.calls[0][0].mentionRoles).toEqual([]);
  });

  it("labels the embed with the environment carried by the event", async () => {
    const { pipeline, enqueue } = setup();

    await pipeline(validEvent({ environment: "staging" }));

    const job = enqueue.mock.calls[0][0];
    expect(job.environment).toBe("staging");
    expect(job.embed.footer?.text).toContain("• STAGING");
  });

  it("falls back to the service environment when the event omits it", async () => {
    const { pipeline, enqueue } = setup({
      config: makeConfig({ environment: "production" }),
    });

    await pipeline(validEvent());

    const job = enqueue.mock.calls[0][0];
    expect(job.environment).toBe("production");
    expect(job.embed.footer?.text).toContain("• PRODUCTION");
  });

  it("falls back to the service environment for an unknown label", async () => {
    const { pipeline, enqueue } = setup({
      config: makeConfig({ environment: "local-dev" }),
    });

    await pipeline(validEvent({ environment: "qa" }));

    const job = enqueue.mock.calls[0][0];
    expect(job.environment).toBe("local-dev");
    expect(job.embed.footer?.text).toContain("• LOCAL-DEV");
  });

  it("skips enqueue for a duplicate event id", async () => {
    const { pipeline, enqueue } = setup({
      guard: { isDuplicate: () => true },
    });

    await pipeline(validEvent());

    expect(enqueue).not.toHaveBeenCalled();
  });

  it("skips enqueue for an unregistered event type", async () => {
    const { pipeline, enqueue } = setup();

    await pipeline(validEvent({ eventType: "campaign.failed" }));

    expect(enqueue).not.toHaveBeenCalled();
  });

  it("rejects sensitive data before enqueue", async () => {
    const { pipeline, enqueue } = setup();
    const event = validEvent();

    await expect(
      pipeline({
        ...event,
        data: { ...event.data, phone: "9876543210" },
      }),
    ).rejects.toThrow(/sensitive/i);
    expect(enqueue).not.toHaveBeenCalled();
  });

  it("rejects a broken event contract before enqueue", async () => {
    const { pipeline, enqueue } = setup();
    const event = validEvent();

    await expect(
      pipeline({
        ...event,
        data: { ...event.data, tenantName: undefined },
      }),
    ).rejects.toThrow(/Invalid payment.completed event/);
    expect(enqueue).not.toHaveBeenCalled();
  });

  it("propagates enqueue failures so the receiver can report them", async () => {
    const producer = fakeProducer();
    vi.spyOn(producer, "enqueue").mockRejectedValue(new Error("redis down"));
    const { pipeline } = setup({ producer });

    await expect(pipeline(validEvent())).rejects.toThrow("redis down");
  });
});
