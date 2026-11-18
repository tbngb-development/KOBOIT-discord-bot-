import { describe, it, expect } from "vitest";
import { resolveKnownEvent } from "../../../src/events/event-contracts";
import { validBatchCompletedEvent } from "../../helpers";

describe("batch.completed contract", () => {
  it("resolves a valid event as supported and typed", () => {
    const result = resolveKnownEvent(validBatchCompletedEvent());

    expect(result.supported).toBe(true);
    if (result.supported) {
      expect(result.event.eventType).toBe("batch.completed");
      expect(result.event.data.batchId).toBe("batch-1");
      expect(result.event.data.campaignName).toBe("Winter Sale 2026");
      expect(result.event.data.totalLeads).toBe(100);
      expect(result.event.data.validLeads).toBe(95);
      expect(result.event.data.invalidLeads).toBe(5);
      expect(result.event.data.provider).toBe("BOLNA");
    }
  });

  it.each([
    ["missing batchId", { batchId: undefined }],
    ["missing campaignId", { campaignId: undefined }],
    ["missing tenantName", { tenantName: undefined }],
    ["negative lead count", { validLeads: -1 }],
    ["non-integer lead count", { totalLeads: 1.5 }],
    ["unknown provider", { provider: "TWILIO" }],
    ["unknown final status", { finalStatus: "FAILED" }],
    ["relative path without leading slash", { dashboardPath: "campaigns/camp-1" }],
  ])("rejects %s", (_label, dataOverrides) => {
    const event = validBatchCompletedEvent();
    expect(() =>
      resolveKnownEvent({
        ...event,
        data: { ...event.data, ...dataOverrides },
      }),
    ).toThrow(/Invalid batch.completed event/);
  });

  it("rejects the wrong event version", () => {
    expect(() =>
      resolveKnownEvent(validBatchCompletedEvent({ eventVersion: 2 })),
    ).toThrow(/Invalid batch.completed event/);
  });
});
