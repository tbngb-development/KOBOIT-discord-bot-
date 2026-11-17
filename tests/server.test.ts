import { describe, it, expect, vi } from "vitest";
import { createShutdownHandler } from "../src/server/shutdown";
import { silentLogger } from "./helpers";

describe("createShutdownHandler", () => {
  it("closes every target exactly once, in order", async () => {
    const calls: string[] = [];
    const handler = createShutdownHandler(silentLogger, [
      { name: "http", close: async () => void calls.push("http") },
      { name: "discord", close: async () => void calls.push("discord") },
    ]);

    await handler();
    await handler();

    expect(calls).toEqual(["http", "discord"]);
  });

  it("keeps closing remaining targets when one fails", async () => {
    const closeWarn = vi.spyOn(silentLogger, "warn");
    const calls: string[] = [];
    const handler = createShutdownHandler(silentLogger, [
      {
        name: "broken",
        close: async () => {
          calls.push("broken");
          throw new Error("close failed");
        },
      },
      { name: "healthy", close: async () => void calls.push("healthy") },
    ]);

    await handler();

    expect(calls).toEqual(["broken", "healthy"]);
    expect(closeWarn).toHaveBeenCalled();
  });
});
