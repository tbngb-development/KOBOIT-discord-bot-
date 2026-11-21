import { describe, it, expect } from "vitest";
import { resolveKnownEvent } from "../../src/events/event-contracts";
import { buildCampaignCreatedEmbed } from "../../src/templates/campaign-created.template";
import { validCampaignCreatedEvent } from "../helpers";

function build() {
  const resolved = resolveKnownEvent(validCampaignCreatedEvent());
  if (!resolved.supported) throw new Error("expected supported event");
  return buildCampaignCreatedEmbed(
    resolved.event,
    "https://app.kooi.in/campaigns/camp-1",
  );
}

describe("buildCampaignCreatedEmbed", () => {
  it("builds an embed with operational details and the dashboard link", () => {
    const embed = build();
    const fields = Object.fromEntries(
      (embed.fields ?? []).map((field) => [field.name, field.value]),
    );

    expect(embed.title).toContain("Campaign created");
    expect(embed.url).toBe("https://app.kooi.in/campaigns/camp-1");
    expect(embed.timestamp).toBe("2026-11-17T10:00:00.000Z");
    expect(fields["Tenant"]).toContain("Acme Motors");
    expect(fields["Tenant"]).toContain("tenant-1");
    expect(fields["Campaign"]).toContain("Winter Sale 2026");
    expect(fields["Campaign ID"]).toBe("`camp-1`");
    expect(fields["Provider"]).toBe("BOLNA");
    expect(fields["Status"]).toBe("DRAFT");
  });

  it("does not serialize sensitive data into the embed", () => {
    const serialized = JSON.stringify(build());

    expect(serialized).not.toContain("transcript");
    expect(serialized).not.toContain("recording");
    expect(serialized).not.toContain("rawFileUrl");
    expect(serialized).not.toContain("csvContent");
  });
});
