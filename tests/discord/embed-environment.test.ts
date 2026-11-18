import { describe, it, expect } from "vitest";
import { applyEnvironmentBadge } from "../../src/discord/embed-environment";
import type { DiscordEmbed } from "../../src/discord/embed.types";

const embed: DiscordEmbed = {
  title: "Payment received",
  footer: { text: "KOOI internal notification" },
};

describe("applyEnvironmentBadge", () => {
  it("appends the environment to an existing footer", () => {
    expect(applyEnvironmentBadge(embed, "staging").footer).toEqual({
      text: "KOOI internal notification • STAGING",
    });
  });

  it("uses a default footer when the embed has none", () => {
    const { footer: _footer, ...withoutFooter } = embed;

    expect(applyEnvironmentBadge(withoutFooter, "local-dev").footer).toEqual({
      text: "KOOI internal notification • LOCAL-DEV",
    });
  });

  it("does not modify the source embed", () => {
    applyEnvironmentBadge(embed, "production");

    expect(embed.footer).toEqual({ text: "KOOI internal notification" });
  });

  it("does not duplicate a badge that is already present", () => {
    const badged = applyEnvironmentBadge(embed, "production");
    const twice = applyEnvironmentBadge(badged, "production");

    expect(twice.footer?.text).toBe("KOOI internal notification • PRODUCTION");
  });

  it("keeps every other embed property unchanged", () => {
    const result = applyEnvironmentBadge(embed, "staging");

    expect(result.title).toBe(embed.title);
    expect(result.color).toBe(embed.color);
  });
});
