import express from "express";
import request from "supertest";
import { describe, it, expect } from "vitest";
import { verifyKooiSignature } from "../../src/middleware/verify-kooi-signature";
import { errorHandler } from "../../src/middleware/error-handler";
import { signBody, silentLogger } from "../helpers";

const SECRET = "test-secret";
const SKEW = 60_000;

function makeApp() {
  const app = express();
  app.use(
    express.json({
      verify: (req, _res, buf) => {
        (req as express.Request & { rawBody?: Buffer }).rawBody = Buffer.from(buf);
      },
    }),
  );
  app.post("/webhook", verifyKooiSignature(SECRET, SKEW, silentLogger), (_req, res) => {
    res.status(200).json({ ok: true });
  });
  app.use(errorHandler);
  return app;
}

const body = { eventId: "evt-1", data: { amount: 100 } };
const raw = JSON.stringify(body);

describe("verifyKooiSignature", () => {
  it("accepts a correctly signed, fresh request", async () => {
    const timestamp = String(Date.now());
    const response = await request(makeApp())
      .post("/webhook")
      .set("Content-Type", "application/json")
      .set("x-kooi-timestamp", timestamp)
      .set("x-kooi-signature", signBody(timestamp, raw, SECRET))
      .send(raw);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ ok: true });
  });

  it("rejects a request with no signature headers", async () => {
    const response = await request(makeApp())
      .post("/webhook")
      .set("Content-Type", "application/json")
      .send(raw);

    expect(response.status).toBe(401);
    expect(response.body.code).toBe("UNAUTHORIZED");
  });

  it("rejects a request signed with the wrong secret", async () => {
    const timestamp = String(Date.now());
    const response = await request(makeApp())
      .post("/webhook")
      .set("Content-Type", "application/json")
      .set("x-kooi-timestamp", timestamp)
      .set("x-kooi-signature", signBody(timestamp, raw, "wrong-secret"))
      .send(raw);

    expect(response.status).toBe(401);
    expect(response.body.code).toBe("UNAUTHORIZED");
  });

  it("rejects a tampered body", async () => {
    const timestamp = String(Date.now());
    const response = await request(makeApp())
      .post("/webhook")
      .set("Content-Type", "application/json")
      .set("x-kooi-timestamp", timestamp)
      .set("x-kooi-signature", signBody(timestamp, raw, SECRET))
      .send(JSON.stringify({ ...body, data: { amount: 999 } }));

    expect(response.status).toBe(401);
  });

  it("rejects an old timestamp outside the replay window", async () => {
    const timestamp = String(Date.now() - SKEW - 1000);
    const response = await request(makeApp())
      .post("/webhook")
      .set("Content-Type", "application/json")
      .set("x-kooi-timestamp", timestamp)
      .set("x-kooi-signature", signBody(timestamp, raw, SECRET))
      .send(raw);

    expect(response.status).toBe(401);
  });

  it("rejects a timestamp too far in the future", async () => {
    const timestamp = String(Date.now() + SKEW + 1000);
    const response = await request(makeApp())
      .post("/webhook")
      .set("Content-Type", "application/json")
      .set("x-kooi-timestamp", timestamp)
      .set("x-kooi-signature", signBody(timestamp, raw, SECRET))
      .send(raw);

    expect(response.status).toBe(401);
  });

  it("rejects a malformed timestamp", async () => {
    const response = await request(makeApp())
      .post("/webhook")
      .set("Content-Type", "application/json")
      .set("x-kooi-timestamp", "not-a-number")
      .set("x-kooi-signature", signBody("not-a-number", raw, SECRET))
      .send(raw);

    expect(response.status).toBe(401);
  });

  it("rejects a non-hex signature without crashing", async () => {
    const response = await request(makeApp())
      .post("/webhook")
      .set("Content-Type", "application/json")
      .set("x-kooi-timestamp", String(Date.now()))
      .set("x-kooi-signature", "zzzz")
      .send(raw);

    expect(response.status).toBe(401);
  });
});
