import { describe, it, expect } from "vitest";
import { createInMemoryIdempotencyGuard } from "../../src/services/idempotency";

describe("in-memory idempotency guard", () => {
  it("flags only repeated event ids", () => {
    const guard = createInMemoryIdempotencyGuard(1000, () => 0);

    expect(guard.isDuplicate("evt-1")).toBe(false);
    expect(guard.isDuplicate("evt-2")).toBe(false);
    expect(guard.isDuplicate("evt-1")).toBe(true);
  });

  it("forgets an event id after the TTL elapses", () => {
    let now = 0;
    const guard = createInMemoryIdempotencyGuard(1000, () => now);

    expect(guard.isDuplicate("evt-1")).toBe(false);
    expect(guard.isDuplicate("evt-1")).toBe(true);

    now = 1001;
    expect(guard.isDuplicate("evt-1")).toBe(false);
  });
});
