import { describe, it, expect } from "vitest";
import {
  composeDashboardUrl,
  resolveChannelId,
  resolveMentionRoles,
} from "../../src/events/routing";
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

describe("resolveMentionRoles", () => {
  const config = makeConfig({
    discord: {
      ...makeConfig().discord,
      roles: { admin: "admin-role", developer: "developer-role" },
    },
  });

  it.each([
    ["payment.completed", ["admin-role"]],
    ["payment.failed", ["admin-role"]],
    ["wallet.low_balance", ["admin-role"]],
    ["batch.uploaded", ["developer-role"]],
    ["batch.completed", ["developer-role"]],
    ["batch.failed", ["developer-role"]],
    ["campaign.created", ["developer-role"]],
    ["system.notification_delivery_failed", ["admin-role", "developer-role"]],
  ])("maps %s to %j", (eventType, expected) => {
    expect(resolveMentionRoles(config, eventType)).toEqual(expected);
  });

  it("returns no roles for an unknown event type", () => {
    expect(resolveMentionRoles(config, "something.new")).toEqual([]);
  });

  it("omits roles that are not configured", () => {
    expect(resolveMentionRoles(makeConfig(), "payment.completed")).toEqual([]);
  });

  it("de-duplicates when both roles share an id", () => {
    const duplicate = makeConfig({
      discord: {
        ...makeConfig().discord,
        roles: { admin: "shared-role", developer: "shared-role" },
      },
    });

    expect(
      resolveMentionRoles(duplicate, "system.notification_delivery_failed"),
    ).toEqual(["shared-role"]);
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
