import { describe, it, expect } from "vitest";
import { resolveKnownEvent } from "../../../src/events/event-contracts";
import { validWalletLowBalanceEvent } from "../../helpers";

describe("wallet.low_balance contract", () => {
  it("resolves a valid event as supported and typed", () => {
    const result = resolveKnownEvent(validWalletLowBalanceEvent());

    expect(result.supported).toBe(true);
    if (result.supported) {
      expect(result.event.eventType).toBe("wallet.low_balance");
      expect(result.event.data.balancePaisa).toBe(40000);
      expect(result.event.data.thresholdPaisa).toBe(50000);
      expect(result.event.data.dashboardPath).toBe("/billing");
    }
  });

  it.each([
    ["missing tenantName", { tenantName: undefined }],
    ["missing tenantId", { tenantId: undefined }],
    ["negative balance", { balancePaisa: -1 }],
    ["non-integer threshold", { thresholdPaisa: 1.5 }],
    ["relative path without leading slash", { dashboardPath: "billing" }],
  ])("rejects %s", (_label, dataOverrides) => {
    const event = validWalletLowBalanceEvent();
    expect(() =>
      resolveKnownEvent({
        ...event,
        data: { ...event.data, ...dataOverrides },
      }),
    ).toThrow(/Invalid wallet.low_balance event/);
  });

  it("rejects the wrong event version", () => {
    expect(() =>
      resolveKnownEvent(validWalletLowBalanceEvent({ eventVersion: 2 })),
    ).toThrow(/Invalid wallet.low_balance event/);
  });
});
