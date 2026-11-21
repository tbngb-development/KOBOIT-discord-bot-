import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../../src/app";
import type { AppConfig } from "../../src/config/env";
import type {
  DeliveryJobData,
  DeliveryProducer,
} from "../../src/queue/delivery-queue";
import { createEventDeliveryPipeline } from "../../src/services/event-delivery-pipeline";
import { createInMemoryIdempotencyGuard } from "../../src/services/idempotency";
import {
  fakeGateway,
  makeConfig,
  signBody,
  signedRequest,
  silentLogger,
  validBatchCompletedEvent,
  validBatchFailedEvent,
  validBatchUploadedEvent,
  validCampaignCompletedEvent,
  validCampaignCreatedEvent,
  validEvent,
  validWalletLowBalanceEvent,
} from "../helpers";

describe("HTTP to delivery queue integration", () => {
  let config: AppConfig;
  let enqueue: ReturnType<typeof vi.fn>;
  let producer: DeliveryProducer;
  let app: ReturnType<typeof createApp>;

  beforeEach(() => {
    config = makeConfig();
    enqueue = vi.fn().mockResolvedValue(undefined);
    producer = {
      enqueue,
      close: vi.fn().mockResolvedValue(undefined),
    };

    const eventSink = createEventDeliveryPipeline({
      config,
      logger: silentLogger,
      producer,
      idempotency: createInMemoryIdempotencyGuard(config.eventDedupeTtlMs),
    });

    app = createApp({
      config,
      logger: silentLogger,
      discord: fakeGateway(),
      eventSink,
    });
  });

  it.each([
    {
      label: "payment.completed",
      build: validEvent,
      channel: "payments-channel",
      title: "Payment",
      url: `${makeConfig().frontendUrl}/billing`,
    },
    {
      label: "batch.uploaded",
      build: validBatchUploadedEvent,
      channel: "batches-channel",
      title: "Batch",
      url: `${makeConfig().frontendUrl}/campaigns/camp-1/batches`,
    },
    {
      label: "batch.completed",
      build: validBatchCompletedEvent,
      channel: "batches-channel",
      title: "Batch",
      url: `${makeConfig().frontendUrl}/campaigns/camp-1/batches`,
    },
    {
      label: "batch.failed",
      build: validBatchFailedEvent,
      channel: "batches-channel",
      title: "failed",
      url: `${makeConfig().frontendUrl}/campaigns/camp-1/batches`,
    },
    {
      label: "campaign.created",
      build: validCampaignCreatedEvent,
      channel: "campaigns-channel",
      title: "Campaign created",
      url: `${makeConfig().frontendUrl}/campaigns/camp-1`,
    },
    {
      label: "campaign.completed",
      build: validCampaignCompletedEvent,
      channel: "campaigns-channel",
      title: "Campaign completed",
      url: `${makeConfig().frontendUrl}/campaigns/camp-1`,
    },
    {
      label: "wallet.low_balance",
      build: validWalletLowBalanceEvent,
      channel: "payments-channel",
      title: "Low wallet balance",
      url: `${makeConfig().frontendUrl}/billing`,
    },
  ])("accepts and queues a signed $label event", async ({
    build,
    channel,
    title,
    url,
  }) => {
    const event = build();

    const response = await signedRequest(app, event);

    expect(response.status).toBe(202);
    expect(response.body.data.eventId).toBe(event.eventId);
    expect(enqueue).toHaveBeenCalledTimes(1);
    const job = enqueue.mock.calls[0][0] as DeliveryJobData;
    expect(job.eventId).toBe(event.eventId);
    expect(job.eventType).toBe(event.eventType);
    expect(job.channelId).toBe(channel);
    expect(job.embed.title).toContain(title);
    expect(job.embed.url).toBe(url);
    expect(job.embed.footer?.text).toContain("• DEVELOPMENT");
    expect(JSON.stringify(job.embed)).not.toMatch(/9876543210|rawFileUrl/i);
  });

  it("labels the queued embed with the environment sent by the backend", async () => {
    const event = validEvent({ environment: "staging" });

    const response = await signedRequest(app, event);

    expect(response.status).toBe(202);
    const job = enqueue.mock.calls[0][0] as DeliveryJobData;
    expect(job.environment).toBe("staging");
    expect(job.embed.footer?.text).toBe(
      "KOOI internal notification • STAGING",
    );
  });

  it("acknowledges a duplicate event id without a second queue job", async () => {
    const event = validEvent();

    const first = await signedRequest(app, event);
    const second = await signedRequest(app, event);

    expect(first.status).toBe(202);
    expect(second.status).toBe(202);
    expect(enqueue).toHaveBeenCalledTimes(1);
  });

  it("acknowledges an unregistered event type without queueing", async () => {
    const response = await signedRequest(
      app,
      validEvent({ eventType: "campaign.failed" }),
    );

    expect(response.status).toBe(202);
    expect(enqueue).not.toHaveBeenCalled();
  });

  it("rejects signed sensitive data before queueing", async () => {
    const event = validEvent();

    const response = await signedRequest(app, {
      ...event,
      data: { ...event.data, phone: "9876543210" },
    });

    expect(response.status).toBe(400);
    expect(response.body.code).toBe("INVALID_EVENT");
    expect(response.body.error).toMatch(/sensitive/i);
    expect(enqueue).not.toHaveBeenCalled();
  });

  it("rejects a body swapped after signing", async () => {
    const original = validEvent();
    const tampered = {
      ...original,
      data: { ...original.data, amountPaisa: 1 },
    };
    const rawOriginal = JSON.stringify(original);
    const timestamp = String(Date.now());

    const response = await request(app)
      .post("/api/v1/events")
      .set("Content-Type", "application/json")
      .set("x-kooi-timestamp", timestamp)
      .set("x-kooi-signature", signBody(timestamp, rawOriginal))
      .send(JSON.stringify(tampered));

    expect(response.status).toBe(401);
    expect(enqueue).not.toHaveBeenCalled();
  });

  it("does not crash the receiver when the queue is unavailable", async () => {
    enqueue.mockRejectedValueOnce(new Error("redis down"));

    const response = await signedRequest(app, validEvent());

    expect(response.status).toBe(500);
    expect(response.body.code).toBe("INTERNAL_ERROR");
  });
});
