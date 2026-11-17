import { Router } from "express";

export interface HealthRouterOptions {
  serviceName: string;
  version: string;
  isReady: () => boolean;
}

export function createHealthRouter(options: HealthRouterOptions): Router {
  const router = Router();

  router.get("/", (_req, res) => {
    res.status(200).json({
      status: "ok",
      service: options.serviceName,
      version: options.version,
      timestamp: new Date().toISOString(),
    });
  });

  router.get("/ready", (_req, res) => {
    if (options.isReady()) {
      res.status(200).json({ status: "ready" });
      return;
    }
    res.status(503).json({ status: "not_ready" });
  });

  return router;
}
