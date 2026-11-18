import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  add: vi.fn(),
  close: vi.fn(),
  Queue: vi.fn(),
  Worker: vi.fn(),
}));

vi.mock("bullmq", () => ({
  Queue: mocks.Queue,
  Worker: mocks.Worker,
}));

import {
  createBullDeliveryProducer,
  DELIVERY_QUEUE_NAME,
  MAX_DELIVERY_ATTEMPTS,
  type DeliveryJobData,
} from "../../src/queue/delivery-queue";
import { makeConfig, silentLogger } from "../helpers";

const job: DeliveryJobData = {
  eventId: "payment.completed:recharge-1:success",
  eventType: "payment.completed",
  channelId: "payments-channel",
  embed: { title: "💰 Payment received" },
  mentionRoles: ["admin-role"],
};

describe("createBullDeliveryProducer", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.add.mockResolvedValue("job-1");
    mocks.close.mockResolvedValue(undefined);
    mocks.Queue.mockImplementation(function () {
      return {
        add: mocks.add,
        close: mocks.close,
      };
    });
  });

  it("configures bounded exponential retries for Discord rate limits and outages", () => {
    createBullDeliveryProducer(makeConfig(), silentLogger);

    expect(mocks.Queue).toHaveBeenCalledTimes(1);
    const [queueName, options] = mocks.Queue.mock.calls[0] as [
      string,
      {
        connection: Record<string, unknown>;
        prefix: string;
        defaultJobOptions: Record<string, unknown>;
      },
    ];

    expect(queueName).toBe(DELIVERY_QUEUE_NAME);
    expect(options.prefix).toBe("{discord}");
    expect(options.connection).toEqual({
      host: "localhost",
      port: 6379,
      password: undefined,
      db: 0,
    });
    expect(options.defaultJobOptions).toEqual({
      attempts: MAX_DELIVERY_ATTEMPTS,
      backoff: { type: "exponential", delay: 1000 },
      removeOnComplete: true,
      removeOnFail: true,
    });
  });

  it("enqueues delivery jobs and closes the queue", async () => {
    const producer = createBullDeliveryProducer(makeConfig(), silentLogger);

    await producer.enqueue(job);
    await producer.close();

    expect(mocks.add).toHaveBeenCalledWith("deliver", job);
    expect(mocks.close).toHaveBeenCalledTimes(1);
  });
});
