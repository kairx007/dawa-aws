export type ApiErrorCode = "BAD_REQUEST" | "NOT_FOUND" | "THROTTLED" | "UNREADABLE_IMAGE" | "INTERNAL" | "NETWORK" | "TIMEOUT" | "OFFLINE";

export class ApiError extends Error {
  constructor(
    readonly code: ApiErrorCode,
    message: string = code,
  ) {
    super(message);
  }
}
