import { describe, it, expect } from "vitest";
import { resolveKnownEvent } from "../../src/events/event-contracts";
import { buildBatchUploadedEmbed } from "../../src/templates/batch-uploaded.template";
import { validBatchUploadedEvent } from "../helpers";

function build() {
  const resolved = resolveKnownEvent(validBatchUploadedEvent());
  if (!resolved.supported) throw new Error("expected supported event");
  return buildBatchUploadedEmbed(
    resolved.event,
    "https://app.kooi.in/campaigns/camp-1/batches",
  );
}

describe("buildBatchUploadedEmbed", () => {
  it("builds an embed with operational details and the dashboard link", () => {
    const embed = build();
    const fields = Object.fromEntries(
      (embed.fields ?? []).map((field) => [field.name, field.value]),
    );

    expect(embed.title).toContain("Batch");
    expect(embed.url).toBe("https://app.kooi.in/campaigns/camp-1/batches");
    expect(embed.timestamp).toBe("2026-11-17T10:00:00.000Z");
    expect(fields["Tenant"]).toContain("Acme Motors");
    expect(fields["Tenant"]).toContain("tenant-1");
    expect(fields["Campaign"]).toContain("Winter Sale 2026");
    expect(fields["Batch ID"]).toBe("`batch-1`");
    expect(fields["Status"]).toBe("PROCESSING");
  });

  it("does not serialize any sensitive data into the embed", () => {
    const serialized = JSON.stringify(build());

    expect(serialized).not.toContain("9876543210");
    expect(serialized).not.toContain("transcript");
    expect(serialized).not.toContain("res.cloudinary.com");
    expect(serialized).not.toContain("rawFileUrl");
    expect(serialized).not.toContain("csvContent");
  });
});
