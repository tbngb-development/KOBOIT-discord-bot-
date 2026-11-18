import { describe, it, expect } from "vitest";
import { resolveKnownEvent } from "../../src/events/event-contracts";
import { buildPaymentCompletedEmbed } from "../../src/templates/payment-completed.template";
import { validEvent } from "../helpers";

function build() {
  const resolved = resolveKnownEvent(validEvent());
  if (!resolved.supported) throw new Error("expected supported event");
  return buildPaymentCompletedEmbed(
    resolved.event,
    "https://app.kooi.in/billing",
  );
}

describe("buildPaymentCompletedEmbed", () => {
  it("builds an embed with operational details and the dashboard link", () => {
    const embed = build();
    const fields = Object.fromEntries(
      (embed.fields ?? []).map((field) => [field.name, field.value]),
    );

    expect(embed.title).toContain("Payment");
    expect(embed.url).toBe("https://app.kooi.in/billing");
    expect(embed.timestamp).toBe("2026-11-17T10:00:00.000Z");
    expect(fields["Tenant"]).toContain("Acme Motors");
    expect(fields["Tenant"]).toContain("tenant-1");
    expect(fields["Amount"]).toContain("₹499.00");
    expect(fields["Purpose"]).toBe("WALLET_TOPUP");
    expect(fields["Recharge ID"]).toBe("`recharge-1`");
    expect(fields["Payment method"]).toBe("upi");
  });

  it("omits optional Razorpay fields when not provided", () => {
    const resolved = resolveKnownEvent(
      validEvent({
        data: {
          tenantName: "Acme Motors",
          tenantId: "tenant-1",
          rechargeId: "recharge-2",
          amountPaisa: 100,
          currency: "INR",
          purpose: "ONBOARDING",
          dashboardPath: "/billing",
        },
      }),
    );
    if (!resolved.supported) throw new Error("expected supported event");

    const embed = buildPaymentCompletedEmbed(
      resolved.event,
      "https://app.kooi.in/billing",
    );
    const names = (embed.fields ?? []).map((field) => field.name);

    expect(names).not.toContain("Razorpay payment ID");
    expect(names).not.toContain("Order ID");
  });

  it("does not serialize any sensitive data into the embed", () => {
    const serialized = JSON.stringify(build());

    expect(serialized).not.toContain("9876543210");
    expect(serialized).not.toContain("transcript");
    expect(serialized).not.toContain("sk_live");
    expect(serialized).not.toContain("res.cloudinary.com");
  });
});
