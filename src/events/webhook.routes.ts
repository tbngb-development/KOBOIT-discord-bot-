import { Router } from "express";
import type { AppConfig } from "../config/env";
import type { Logger } from "../logging/logger";
import { verifyKooiSignature } from "../middleware/verify-kooi-signature";
import { validateEventEnvelope } from "./event-validator";
import type { EventSink } from "./event-validator";

export interface WebhookRouterDependencies {
  config: AppConfig;
  logger: Logger;
  eventSink: EventSink;
}

export function createWebhookRouter(deps: WebhookRouterDependencies): Router {
  const router = Router();

  router.post(
    "/events",
    verifyKooiSignature(
      deps.config.webhook.secret,
      deps.config.webhook.timestampSkewMs,
      deps.logger,
    ),
    async (req, res) => {
      const event = validateEventEnvelope(req.body);
      await deps.eventSink(event);

      deps.logger.info("event accepted", {
        eventId: event.eventId,
        eventType: event.eventType,
        tenantId: event.tenantId,
      });

      res.status(202).json({
        success: true,
        message: "Event accepted",
        data: { eventId: event.eventId },
      });
    },
  );

  return router;
}
