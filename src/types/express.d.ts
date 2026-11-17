import "express";

declare global {
  namespace Express {
    interface Request {
      /** Raw request bytes captured by express.json({ verify }) for HMAC checks. */
      rawBody?: Buffer;
    }
  }
}

export {};
