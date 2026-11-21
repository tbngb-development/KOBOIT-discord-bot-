import { describe, it, expect } from "vitest";
import { resolveKnownEvent } from "../../src/events/event-contracts";
import { buildCampaignCompletedEmbed } from "../../src/templates/campaign-completed.template";
import { validCampaignCompletedEvent } from "../helpers";

function build() {
  const resolved = resolveKnownEvent(validCampaignCompletedEvent());
  if (!resolved.supported) throw new Error("expected supported event");
  return buildCampaignCompletedEmbed(
    resolved.event,
    "https://app.kooi.in/campaigns/camp-1",
  );
}

describe("buildCampaignCompletedEmbed", () => {
  it("builds an embed with final campaign counters and the dashboard link", () => {
    const embed = build();
    const fields = Object.fromEntries(
      (embed.fields ?? []).map((field) => [field.name, field.value]),
    );

    expect(embed.title).toContain("Campaign completed");
    expect(embed.url).toBe("https://app.kooi.in/campaigns/camp-1");
    expect(embed.timestamp).toBe("2026-11-17T12:00:00.000Z");
    expect(fields["Tenant"]).toContain("Acme Motors");
    expect(fields["Tenant"]).toContain("tenant-1");
    expect(fields["Campaign"]).toContain("Winter Sale 2026");
    expect(fields["Campaign ID"]).toBe("`camp-1`");
    expect(fields["Provider"]).toBe("BOLNA");
    expect(fields["Contacts"]).toBe(
      "100 total · 95 called · 80 completed · 15 failed",
    );
  });

  it("does not serialize sensitive data into the embed", () => {
    const serialized = JSON.stringify(build());

    expect(serialized).not.toContain("phone");
    expect(serialized).not.toContain("transcript");
    expect(serialized).not.toContain("recording");
    expect(serialized).not.toContain("rawFileUrl");
  });
});
