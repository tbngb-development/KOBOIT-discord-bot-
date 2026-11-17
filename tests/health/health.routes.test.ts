import express from "express";
import request from "supertest";
import { describe, it, expect } from "vitest";
import { createHealthRouter } from "../../src/health/health.routes";
import { errorHandler } from "../../src/middleware/error-handler";

function makeApp(isReady: () => boolean) {
  const app = express();
  app.use(
    "/health",
    createHealthRouter({
      serviceName: "kooi-discord-notification-service",
      version: "0.1.0",
      isReady,
    }),
  );
  app.use(errorHandler);
  return app;
}

describe("health routes", () => {
  it("GET /health reports liveness without touching dependencies", async () => {
    const isReady = () => {
      throw new Error("should not be called");
    };
    const response = await request(makeApp(isReady)).get("/health");

    expect(response.status).toBe(200);
    expect(response.body.status).toBe("ok");
    expect(response.body.service).toBe("kooi-discord-notification-service");
    expect(response.body.version).toBe("0.1.0");
    expect(typeof response.body.timestamp).toBe("string");
  });

  it("GET /health/ready returns 200 when discord is ready", async () => {
    const response = await request(makeApp(() => true)).get("/health/ready");

    expect(response.status).toBe(200);
    expect(response.body.status).toBe("ready");
  });

  it("GET /health/ready returns 503 when discord is not ready", async () => {
    const response = await request(makeApp(() => false)).get("/health/ready");

    expect(response.status).toBe(503);
    expect(response.body.status).toBe("not_ready");
  });
});
