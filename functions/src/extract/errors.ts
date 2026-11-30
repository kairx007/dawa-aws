/** Step Functions matches on `name` (errorType): UnreadableImageError → HTTP 422 UNREADABLE_IMAGE. */
export class UnreadableImageError extends Error {
  override readonly name = "UnreadableImageError";
}

/** Provider rate limit hit (e.g. Groq 429); Step Functions may retry with backoff. */
export class ThrottledError extends Error {
  override readonly name = "ThrottledError";
}

/** Model output failed validation twice. */
export class ModelOutputError extends Error {
  override readonly name = "ModelOutputError";
}
