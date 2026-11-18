import { describe, it, expect } from "vitest";
import { resolveKnownEvent } from "../../../src/events/event-contracts";
import { validEvent } from "../../helpers";

describe("payment.completed contract", () => {
  it("resolves a valid event as supported and typed", () => {
    const result = resolveKnownEvent(validEvent());

    expect(result.supported).toBe(true);
    if (result.supported) {
      expect(result.event.eventType).toBe("payment.completed");
      expect(result.event.data.tenantName).toBe("Acme Motors");
      expect(result.event.data.amountPaisa).toBe(49900);
      expect(result.event.data.purpose).toBe("WALLET_TOPUP");
    }
  });

  it("treats unregistered event types as unsupported without throwing", () => {
    const result = resolveKnownEvent(
      validEvent({ eventType: "campaign.created", eventVersion: 1 }),
    );

    expect(result.supported).toBe(false);
  });

  it.each([
    ["missing tenantName", { tenantName: undefined }],
    ["negative amount", { amountPaisa: -1 }],
    ["fractional amount", { amountPaisa: 10.5 }],
    ["unknown purpose", { purpose: "GIFT" }],
    ["relative path without leading slash", { dashboardPath: "billing" }],
    ["missing rechargeId", { rechargeId: undefined }],
    ["missing currency", { currency: undefined }],
  ])("rejects %s", (_label, dataOverrides) => {
    const event = validEvent();
    expect(() =>
      resolveKnownEvent({ ...event, data: { ...event.data, ...dataOverrides } }),
    ).toThrow(/Invalid payment.completed event/);
  });

  it("rejects the wrong event version", () => {
    expect(() => resolveKnownEvent(validEvent({ eventVersion: 2 }))).toThrow(
      /Invalid payment.completed event/,
    );
  });
});
