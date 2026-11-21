import { describe, it, expect } from "vitest";
import { resolveKnownEvent } from "../../../src/events/event-contracts";
import { validCampaignCompletedEvent } from "../../helpers";

describe("campaign.completed contract", () => {
  it("resolves a valid event as supported and typed", () => {
    const result = resolveKnownEvent(validCampaignCompletedEvent());

    expect(result.supported).toBe(true);
    if (result.supported) {
      expect(result.event.eventType).toBe("campaign.completed");
      expect(result.event.data.campaignId).toBe("camp-1");
      expect(result.event.data.campaignName).toBe("Winter Sale 2026");
      expect(result.event.data.provider).toBe("BOLNA");
      expect(result.event.data.totalLeads).toBe(100);
      expect(result.event.data.calledLeads).toBe(95);
      expect(result.event.data.completedLeads).toBe(80);
      expect(result.event.data.failedLeads).toBe(15);
    }
  });

  it.each([
    ["missing campaignId", { campaignId: undefined }],
    ["missing tenantName", { tenantName: undefined }],
    ["unknown provider", { provider: "TWILIO" }],
    ["negative lead count", { calledLeads: -1 }],
    ["non-integer lead count", { completedLeads: 1.5 }],
    ["relative path without leading slash", { dashboardPath: "campaigns/camp-1" }],
  ])("rejects %s", (_label, dataOverrides) => {
    const event = validCampaignCompletedEvent();
    expect(() =>
      resolveKnownEvent({
        ...event,
        data: { ...event.data, ...dataOverrides },
      }),
    ).toThrow(/Invalid campaign.completed event/);
  });

  it("rejects the wrong event version", () => {
    expect(() =>
      resolveKnownEvent(validCampaignCompletedEvent({ eventVersion: 2 })),
    ).toThrow(/Invalid campaign.completed event/);
  });
});
