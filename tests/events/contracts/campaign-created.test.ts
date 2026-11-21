import { describe, it, expect } from "vitest";
import { resolveKnownEvent } from "../../../src/events/event-contracts";
import { validCampaignCreatedEvent } from "../../helpers";

describe("campaign.created contract", () => {
  it("resolves a valid event as supported and typed", () => {
    const result = resolveKnownEvent(validCampaignCreatedEvent());

    expect(result.supported).toBe(true);
    if (result.supported) {
      expect(result.event.eventType).toBe("campaign.created");
      expect(result.event.data.campaignId).toBe("camp-1");
      expect(result.event.data.campaignName).toBe("Winter Sale 2026");
      expect(result.event.data.provider).toBe("BOLNA");
      expect(result.event.data.status).toBe("DRAFT");
      expect(result.event.data.totalLeads).toBe(0);
    }
  });

  it.each([
    ["missing campaignId", { campaignId: undefined }],
    ["missing tenantName", { tenantName: undefined }],
    ["unknown provider", { provider: "TWILIO" }],
    ["unknown status", { status: "RUNNING" }],
    ["negative lead count", { totalLeads: -1 }],
    ["non-integer lead count", { totalLeads: 1.5 }],
    ["relative path without leading slash", { dashboardPath: "campaigns/camp-1" }],
  ])("rejects %s", (_label, dataOverrides) => {
    const event = validCampaignCreatedEvent();
    expect(() =>
      resolveKnownEvent({
        ...event,
        data: { ...event.data, ...dataOverrides },
      }),
    ).toThrow(/Invalid campaign.created event/);
  });

  it("rejects the wrong event version", () => {
    expect(() =>
      resolveKnownEvent(validCampaignCreatedEvent({ eventVersion: 2 })),
    ).toThrow(/Invalid campaign.created event/);
  });
});
