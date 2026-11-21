import { createHmac } from "node:crypto";
import request from "supertest";
import type { Express } from "express";
import type { AppConfig } from "../src/config/env";
import type { DiscordGateway } from "../src/discord/discord-client";
import type { DeliveryProducer } from "../src/queue/delivery-queue";
import type { Logger } from "../src/logging/logger";

export const silentLogger: Logger = {
  info: () => {},
  warn: () => {},
  error: () => {},
  debug: () => {},
};

export function makeConfig(overrides: Partial<AppConfig> = {}): AppConfig {
  return {
    port: 3005,
    nodeEnv: "test",
    isDev: false,
    environment: "development",
    logLevel: "silent",
    serviceName: "kooi-discord-notification-service",
    version: "0.1.0",
    frontendUrl: "http://localhost:3001",
    redis: {
      url: "redis://localhost:6379",
      prefix: "{discord}",
    },
    eventDedupeTtlMs: 3_600_000,
    discord: {
      botToken: "test-token",
      clientId: "test-client",
      guildId: "test-guild",
      channels: {
        payments: "payments-channel",
        campaigns: "campaigns-channel",
        batches: "batches-channel",
        system: "system-channel",
      },
      roles: {
        admin: undefined,
        developer: undefined,
      },
    },
    webhook: {
      secret: "test-secret",
      timestampSkewMs: 60_000,
    },
    ...overrides,
  };
}

export function fakeGateway(
  ready = true,
  sendEmbed: DiscordGateway["sendEmbed"] = async () => "msg-1",
): DiscordGateway {
  return {
    login: async () => {},
    destroy: async () => {},
    isReady: () => ready,
    sendEmbed,
  };
}

export function fakeProducer(): DeliveryProducer {
  return {
    enqueue: async () => {},
    close: async () => {},
  };
}

export function validEvent(overrides: Record<string, unknown> = {}) {
  return {
    eventId: "payment.completed:recharge-1:success",
    eventType: "payment.completed",
    eventVersion: 1,
    occurredAt: "2026-11-17T10:00:00.000Z",
    tenantId: "tenant-1",
    source: "kooi-backend",
    data: {
      tenantName: "Acme Motors",
      tenantId: "tenant-1",
      rechargeId: "recharge-1",
      razorpayOrderId: "order_ABC123",
      razorpayPaymentId: "pay_XYZ789",
      amountPaisa: 49900,
      currency: "INR",
      purpose: "WALLET_TOPUP",
      paymentMethod: "upi",
      dashboardPath: "/billing",
    },
    ...overrides,
  };
}

export function validBatchUploadedEvent(overrides: Record<string, unknown> = {}) {
  return {
    eventId: "batch.uploaded:batch-1:created",
    eventType: "batch.uploaded",
    eventVersion: 1,
    occurredAt: "2026-11-17T10:00:00.000Z",
    tenantId: "tenant-1",
    source: "kooi-backend",
    data: {
      tenantName: "Acme Motors",
      tenantId: "tenant-1",
      campaignId: "camp-1",
      campaignName: "Winter Sale 2026",
      batchId: "batch-1",
      batchName: "BTH001-winter-sale-2026-lb_8f21e4b3",
      status: "PROCESSING",
      provider: "BOLNA",
      dashboardPath: "/campaigns/camp-1/batches",
    },
    ...overrides,
  };
}

export function validBatchCompletedEvent(overrides: Record<string, unknown> = {}) {
  return {
    eventId: "batch.completed:batch-1:processed",
    eventType: "batch.completed",
    eventVersion: 1,
    occurredAt: "2026-11-17T10:05:00.000Z",
    tenantId: "tenant-1",
    source: "kooi-backend",
    data: {
      tenantName: "Acme Motors",
      tenantId: "tenant-1",
      campaignId: "camp-1",
      campaignName: "Winter Sale 2026",
      batchId: "batch-1",
      batchName: "BTH001-winter-sale-2026-lb_8f21e4b3",
      provider: "BOLNA",
      totalLeads: 100,
      validLeads: 95,
      invalidLeads: 5,
      finalStatus: "CREATED",
      dashboardPath: "/campaigns/camp-1/batches",
    },
    ...overrides,
  };
}

export function validBatchFailedEvent(overrides: Record<string, unknown> = {}) {
  return {
    eventId: "batch.failed:batch-1:processing",
    eventType: "batch.failed",
    eventVersion: 1,
    occurredAt: "2026-11-17T10:04:00.000Z",
    tenantId: "tenant-1",
    source: "kooi-backend",
    data: {
      tenantName: "Acme Motors",
      tenantId: "tenant-1",
      campaignId: "camp-1",
      campaignName: "Winter Sale 2026",
      batchId: "batch-1",
      batchName: "BTH001-winter-sale-2026-lb_8f21e4b3",
      provider: "BOLNA",
      failureReason: "Uploaded file contains no data rows.",
      dashboardPath: "/campaigns/camp-1/batches",
    },
    ...overrides,
  };
}

export function validCampaignCreatedEvent(overrides: Record<string, unknown> = {}) {
  return {
    eventId: "campaign.created:camp-1:created",
    eventType: "campaign.created",
    eventVersion: 1,
    occurredAt: "2026-11-17T10:00:00.000Z",
    tenantId: "tenant-1",
    source: "kooi-backend",
    data: {
      tenantName: "Acme Motors",
      tenantId: "tenant-1",
      campaignId: "camp-1",
      campaignName: "Winter Sale 2026",
      provider: "BOLNA",
      status: "DRAFT",
      totalLeads: 0,
      dashboardPath: "/campaigns/camp-1",
    },
    ...overrides,
  };
}

export function validCampaignCompletedEvent(overrides: Record<string, unknown> = {}) {
  return {
    eventId: "campaign.completed:camp-1:completed",
    eventType: "campaign.completed",
    eventVersion: 1,
    occurredAt: "2026-11-17T12:00:00.000Z",
    tenantId: "tenant-1",
    source: "kooi-backend",
    data: {
      tenantName: "Acme Motors",
      tenantId: "tenant-1",
      campaignId: "camp-1",
      campaignName: "Winter Sale 2026",
      provider: "BOLNA",
      totalLeads: 100,
      calledLeads: 95,
      completedLeads: 80,
      failedLeads: 15,
      dashboardPath: "/campaigns/camp-1",
    },
    ...overrides,
  };
}

export function validWalletLowBalanceEvent(overrides: Record<string, unknown> = {}) {
  return {
    eventId: "wallet.low_balance:tenant-1:crossed",
    eventType: "wallet.low_balance",
    eventVersion: 1,
    occurredAt: "2026-11-17T10:06:00.000Z",
    tenantId: "tenant-1",
    source: "kooi-backend",
    data: {
      tenantName: "Acme Motors",
      tenantId: "tenant-1",
      balancePaisa: 40000,
      thresholdPaisa: 50000,
      dashboardPath: "/billing",
    },
    ...overrides,
  };
}

export function signBody(
  timestamp: string,
  rawBody: string,
  secret = "test-secret",
): string {
  return createHmac("sha256", secret)
    .update(`${timestamp}.`)
    .update(Buffer.from(rawBody, "utf8"))
    .digest("hex");
}

export function signedRequest(
  app: Express,
  body: unknown,
  options: {
    secret?: string;
    timestamp?: string;
    signature?: string;
  } = {},
) {
  const raw = typeof body === "string" ? body : JSON.stringify(body);
  const timestamp = options.timestamp ?? String(Date.now());
  const signature =
    options.signature ?? signBody(timestamp, raw, options.secret ?? "test-secret");

  return request(app)
    .post("/api/v1/events")
    .set("Content-Type", "application/json")
    .set("x-kooi-timestamp", timestamp)
    .set("x-kooi-signature", signature)
    .send(raw);
}
