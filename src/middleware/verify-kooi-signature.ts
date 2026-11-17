import { createHmac, timingSafeEqual } from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { UnauthorizedError } from "../errors/app-error";
import type { Logger } from "../logging/logger";

export const TIMESTAMP_HEADER = "x-kooi-timestamp";
export const SIGNATURE_HEADER = "x-kooi-signature";

function isHexSha256(value: string): boolean {
  return /^[0-9a-f]{64}$/i.test(value);
}

function signaturesMatch(expected: string, provided: string): boolean {
  if (!isHexSha256(provided)) return false;

  const expectedBuffer = Buffer.from(expected, "hex");
  const providedBuffer = Buffer.from(provided, "hex");
  if (expectedBuffer.length !== providedBuffer.length) return false;

  return timingSafeEqual(expectedBuffer, providedBuffer);
}

/** Signature covers: `<timestamp>.<exact raw request bytes>`. */
export function computeKooiSignature(
  secret: string,
  timestamp: string,
  rawBody: Buffer | string,
): string {
  const body = typeof rawBody === "string" ? Buffer.from(rawBody, "utf8") : rawBody;
  return createHmac("sha256", secret)
    .update(`${timestamp}.`)
    .update(body)
    .digest("hex");
}

export function verifyKooiSignature(secret: string, skewMs: number, logger?: Logger) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const reject = (reason: string, meta: Record<string, unknown> = {}): void => {
      logger?.warn("webhook authentication failed", { reason, ...meta });
      next(new UnauthorizedError());
    };

    const timestamp = req.header(TIMESTAMP_HEADER);
    const signature = req.header(SIGNATURE_HEADER);

    if (!timestamp || !signature) {
      reject("missing signature headers");
      return;
    }

    const sentAt = Number(timestamp);
    if (!Number.isFinite(sentAt)) {
      reject("malformed timestamp");
      return;
    }

    if (Math.abs(Date.now() - sentAt) > skewMs) {
      reject("timestamp outside replay window", { timestamp });
      return;
    }

    const rawBody = req.rawBody ?? Buffer.from("");
    const expected = computeKooiSignature(secret, timestamp, rawBody);
    if (!signaturesMatch(expected, signature)) {
      reject("signature mismatch");
      return;
    }

    next();
  };
}
