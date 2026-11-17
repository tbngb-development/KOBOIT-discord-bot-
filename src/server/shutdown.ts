import type { Logger } from "../logging/logger";

export interface ShutdownTarget {
  name: string;
  close: () => Promise<void>;
}

/**
 * Builds an idempotent shutdown routine. Every target is attempted even if an
 * earlier one fails, so a stuck Discord connection never blocks HTTP cleanup.
 */
export function createShutdownHandler(
  logger: Logger,
  targets: ShutdownTarget[],
): () => Promise<void> {
  let shuttingDown = false;

  return async () => {
    if (shuttingDown) return;
    shuttingDown = true;

    for (const target of targets) {
      try {
        await target.close();
        logger.info("shutdown target closed", { target: target.name });
      } catch (error) {
        logger.warn("shutdown target failed", {
          target: target.name,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }

    logger.info("shutdown complete");
  };
}
