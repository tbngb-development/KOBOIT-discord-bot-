import type { NextFunction, Request, Response } from "express";
import { AppError } from "../errors/app-error";

/** Terminal Express error middleware. Never leaks stack traces or internals. */
export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      success: false,
      error: err.message,
      code: err.code,
    });
    return;
  }

  if (err instanceof SyntaxError && "body" in err) {
    res.status(400).json({
      success: false,
      error: "Malformed JSON body",
      code: "INVALID_JSON",
    });
    return;
  }

  res.status(500).json({
    success: false,
    error: "Internal server error",
    code: "INTERNAL_ERROR",
  });
}
