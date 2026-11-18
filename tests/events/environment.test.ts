import { describe, it, expect } from "vitest";
import {
  ENVIRONMENTS,
  environmentLabel,
  isKooiEnvironment,
  normalizeEnvironment,
} from "../../src/events/environment";

describe("environment helpers", () => {
  it("exposes the four supported deployment labels", () => {
    expect(ENVIRONMENTS).toEqual([
      "local-dev",
      "development",
      "staging",
      "production",
    ]);
  });

  it("recognizes only supported labels", () => {
    expect(isKooiEnvironment("staging")).toBe(true);
    expect(isKooiEnvironment("STAGING")).toBe(false);
    expect(isKooiEnvironment("qa")).toBe(false);
    expect(isKooiEnvironment(undefined)).toBe(false);
    expect(isKooiEnvironment(1)).toBe(false);
  });

  it("keeps known values and falls back for unknown or missing ones", () => {
    expect(normalizeEnvironment("production", "development")).toBe("production");
    expect(normalizeEnvironment("qa", "staging")).toBe("staging");
    expect(normalizeEnvironment(undefined, "local-dev")).toBe("local-dev");
    expect(normalizeEnvironment(null, "development")).toBe("development");
  });

  it("renders an uppercase Discord label", () => {
    expect(environmentLabel("local-dev")).toBe("LOCAL-DEV");
    expect(environmentLabel("staging")).toBe("STAGING");
  });
});
