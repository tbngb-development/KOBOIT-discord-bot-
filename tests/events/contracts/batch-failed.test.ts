import { describe, it, expect } from "vitest";
import { resolveKnownEvent } from "../../../src/events/event-contracts";
import { validBatchFailedEvent } from "../../helpers";

describe("batch.failed contract", () => {
  it("resolves a valid event as supported and typed", () => {
    const result = resolveKnownEvent(validBatchFailedEvent());

    expect(result.supported).toBe(true);
    if (result.supported) {
      expect(result.event.eventType).toBe("batch.failed");
      expect(result.event.data.batchId).toBe("batch-1");
      expect(result.event.data.failureReason).toBe(
        "Uploaded file contains no data rows.",
      );
      expect(result.event.data.provider).toBe("BOLNA");
    }
  });

  it.each([
    ["missing batchId", { batchId: undefined }],
    ["missing campaignId", { campaignId: undefined }],
    ["missing tenantName", { tenantName: undefined }],
    ["empty failure reason", { failureReason: "" }],
    ["unknown provider", { provider: "TWILIO" }],
    ["relative path without leading slash", { dashboardPath: "campaigns/camp-1" }],
  ])("rejects %s", (_label, dataOverrides) => {
    const event = validBatchFailedEvent();
    expect(() =>
      resolveKnownEvent({
        ...event,
        data: { ...event.data, ...dataOverrides },
      }),
    ).toThrow(/Invalid batch.failed event/);
  });

  it("rejects the wrong event version", () => {
    expect(() =>
      resolveKnownEvent(validBatchFailedEvent({ eventVersion: 2 })),
    ).toThrow(/Invalid batch.failed event/);
  });
});
