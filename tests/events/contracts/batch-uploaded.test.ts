import { describe, it, expect } from "vitest";
import { resolveKnownEvent } from "../../../src/events/event-contracts";
import { validBatchUploadedEvent } from "../../helpers";

describe("batch.uploaded contract", () => {
  it("resolves a valid event as supported and typed", () => {
    const result = resolveKnownEvent(validBatchUploadedEvent());

    expect(result.supported).toBe(true);
    if (result.supported) {
      expect(result.event.eventType).toBe("batch.uploaded");
      expect(result.event.data.tenantName).toBe("Acme Motors");
      expect(result.event.data.batchId).toBe("batch-1");
      expect(result.event.data.campaignName).toBe("Winter Sale 2026");
      expect(result.event.data.status).toBe("PROCESSING");
      expect(result.event.data.provider).toBe("BOLNA");
    }
  });

  it.each([
    ["missing batchId", { batchId: undefined }],
    ["missing campaignId", { campaignId: undefined }],
    ["missing tenantName", { tenantName: undefined }],
    ["unknown status", { status: "COMPLETED" }],
    ["unknown provider", { provider: "TWILIO" }],
    ["relative path without leading slash", { dashboardPath: "campaigns/camp-1" }],
  ])("rejects %s", (_label, dataOverrides) => {
    const event = validBatchUploadedEvent();
    expect(() =>
      resolveKnownEvent({
        ...event,
        data: { ...event.data, ...dataOverrides },
      }),
    ).toThrow(/Invalid batch.uploaded event/);
  });

  it("rejects the wrong event version", () => {
    expect(() =>
      resolveKnownEvent(validBatchUploadedEvent({ eventVersion: 2 })),
    ).toThrow(/Invalid batch.uploaded event/);
  });
});
