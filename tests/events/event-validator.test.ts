import { describe, it, expect } from "vitest";
import { validateEventEnvelope } from "../../src/events/event-validator";
import { validEvent } from "../helpers";

describe("validateEventEnvelope", () => {
  it("returns a typed envelope for a valid event", () => {
    const event = validEvent();
    const parsed = validateEventEnvelope(event);

    expect(parsed.eventId).toBe(event.eventId);
    expect(parsed.eventType).toBe("payment.completed");
    expect(parsed.eventVersion).toBe(1);
    expect(parsed.tenantId).toBe("tenant-1");
    expect(parsed.data).toEqual(event.data);
    expect(parsed.environment).toBeUndefined();
  });

  it("preserves an optional environment label", () => {
    const parsed = validateEventEnvelope(
      validEvent({ environment: "staging" }),
    );

    expect(parsed.environment).toBe("staging");
  });

  it("accepts an unknown environment label so render can fall back", () => {
    const parsed = validateEventEnvelope(validEvent({ environment: "qa" }));

    expect(parsed.environment).toBe("qa");
  });

  it.each([
    ["a non-object body", "not-an-object"],
    ["a null body", null],
    ["a missing eventId", { ...validEvent(), eventId: undefined }],
    ["an empty eventType", { ...validEvent(), eventType: "" }],
    ["a missing tenantId", { ...validEvent(), tenantId: undefined }],
    ["a missing data object", { ...validEvent(), data: undefined }],
    ["a non-integer eventVersion", { ...validEvent(), eventVersion: 1.5 }],
    ["a non-ISO occurredAt", { ...validEvent(), occurredAt: "yesterday" }],
  ])("rejects %s", (_label, body) => {
    expect(() => validateEventEnvelope(body)).toThrow();
  });
});
