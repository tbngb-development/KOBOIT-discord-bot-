import request from "supertest";
import { describe, it, expect, vi } from "vitest";
import { createApp } from "../../src/app";
import {
  fakeGateway,
  makeConfig,
  signBody,
  silentLogger,
  validEvent,
} from "../helpers";

function makeTestApp(eventSink = vi.fn().mockResolvedValue(undefined)) {
  const app = createApp({
    config: makeConfig(),
    logger: silentLogger,
    discord: fakeGateway(),
    eventSink,
  });
  return { app, eventSink };
}

function postSigned(app: ReturnType<typeof createApp>, body: unknown) {
  const raw = JSON.stringify(body);
  const timestamp = String(Date.now());
  return request(app)
    .post("/api/v1/events")
    .set("Content-Type", "application/json")
    .set("x-kooi-timestamp", timestamp)
    .set("x-kooi-signature", signBody(timestamp, raw))
    .send(raw);
}

describe("POST /api/v1/events", () => {
  it("accepts a correctly signed event and returns 202 with the event id", async () => {
    const { app, eventSink } = makeTestApp();
    const event = validEvent();

    const response = await postSigned(app, event);

    expect(response.status).toBe(202);
    expect(response.body.success).toBe(true);
    expect(response.body.data.eventId).toBe(event.eventId);
    expect(eventSink).toHaveBeenCalledTimes(1);
    expect(eventSink.mock.calls[0][0].eventType).toBe("payment.completed");
  });

  it("rejects a signed but malformed event with 400", async () => {
    const { app, eventSink } = makeTestApp();

    const response = await postSigned(app, { eventType: "payment.completed" });

    expect(response.status).toBe(400);
    expect(response.body.code).toBe("INVALID_EVENT");
    expect(eventSink).not.toHaveBeenCalled();
  });

  it("rejects an unsigned request with 401", async () => {
    const { app, eventSink } = makeTestApp();

    const response = await request(app)
      .post("/api/v1/events")
      .set("Content-Type", "application/json")
      .send(JSON.stringify(validEvent()));

    expect(response.status).toBe(401);
    expect(eventSink).not.toHaveBeenCalled();
  });

  it("rejects a replayed timestamp with 401", async () => {
    const { app, eventSink } = makeTestApp();
    const raw = JSON.stringify(validEvent());
    const stale = String(Date.now() - 120_000);

    const response = await request(app)
      .post("/api/v1/events")
      .set("Content-Type", "application/json")
      .set("x-kooi-timestamp", stale)
      .set("x-kooi-signature", signBody(stale, raw))
      .send(raw);

    expect(response.status).toBe(401);
    expect(eventSink).not.toHaveBeenCalled();
  });
});
