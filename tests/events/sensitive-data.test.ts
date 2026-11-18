import { describe, it, expect } from "vitest";
import { assertNoSensitiveData } from "../../src/events/sensitive-data";
import { validEvent } from "../helpers";

describe("assertNoSensitiveData", () => {
  it("accepts a clean operational payload", () => {
    expect(() => assertNoSensitiveData(validEvent().data)).not.toThrow();
  });

  it.each([
    ["a phone key", { phone: "9876543210" }],
    ["a contactNumber key", { contactNumber: "+919876543210" }],
    ["a transcript key", { transcript: "hello" }],
    ["a recording key", { recording: "https://example.com/a.wav" }],
    ["an apiKey key", { apiKey: "sk_live_123" }],
    ["a password key", { password: "hunter2" }],
    ["a csvContent key", { csvContent: "phone,name\n9876543210,A" }],
    ["a rawFileUrl key", { rawFileUrl: "https://example.com/leads.csv" }],
    ["a cloudinary URL value", { note: "https://res.cloudinary.com/kooi/raw.csv" }],
    ["an arbitrary raw URL", { note: "https://drive.google.com/file" }],
    ["a phone number in a value", { note: "call 9876543210 now" }],
  ])("rejects %s", (_label, extra) => {
    const data = { ...validEvent().data, ...extra };
    expect(() => assertNoSensitiveData(data)).toThrow(/sensitive/i);
  });

  it("rejects sensitive fields nested inside an object", () => {
    const data = {
      ...validEvent().data,
      metadata: { nested: { transcript: "secret call" } },
    };
    expect(() => assertNoSensitiveData(data)).toThrow(/sensitive/i);
  });
});
