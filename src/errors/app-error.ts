/** Base class for errors that map to a deliberate HTTP response. */
export class AppError extends Error {
  constructor(
    message: string,
    readonly statusCode: number,
    readonly code: string,
  ) {
    super(message);
    this.name = new.target.name;
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = "Invalid or missing webhook signature") {
    super(message, 401, "UNAUTHORIZED");
  }
}

export class EventValidationError extends AppError {
  constructor(message = "Invalid event envelope") {
    super(message, 400, "INVALID_EVENT");
  }
}
