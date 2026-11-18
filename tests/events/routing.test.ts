import { describe, it, expect } from "vitest";
import { composeDashboardUrl, resolveChannelId } from "../../src/events/routing";
import { makeConfig } from "../helpers";

describe("resolveChannelId", () => {
  const config = makeConfig();

  it.each([
    ["payment.completed", "payments-channel"],
    ["payment.failed", "payments-channel"],
    ["wallet.low_balance", "payments-channel"],
    ["campaign.created", "campaigns-channel"],
    ["campaign.started", "campaigns-channel"],
    ["campaign.completed", "campaigns-channel"],
    ["campaign.failed", "campaigns-channel"],
    ["batch.uploaded", "batches-channel"],
    ["batch.completed", "batches-channel"],
    ["batch.failed", "batches-channel"],
    ["system.notification_delivery_failed", "system-channel"],
  ])("routes %s", (eventType, expected) => {
    expect(resolveChannelId(config, eventType)).toBe(expected);
  });

  it("returns undefined for an unknown event type", () => {
    expect(resolveChannelId(config, "something.new")).toBeUndefined();
  });
});

describe("composeDashboardUrl", () => {
  it("joins a relative dashboard path to the frontend URL", () => {
    expect(composeDashboardUrl("https://app.kooi.in", "/billing")).toBe(
      "https://app.kooi.in/billing",
    );
  });

  it("normalizes a trailing slash on the base URL", () => {
    expect(
      composeDashboardUrl("https://app.kooi.in/", "/campaigns/camp-1"),
    ).toBe("https://app.kooi.in/campaigns/camp-1");
  });
});
