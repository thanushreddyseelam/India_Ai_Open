export class TwiggyError extends Error {
  public readonly code: string;
  public readonly status: number;
  public readonly details?: Record<string, unknown>;

  constructor(code: string, message: string, status = 400, details?: Record<string, unknown>) {
    super(message);
    this.name = "TwiggyError";
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

export function formatErrorResponse(err: unknown): {
  status: number;
  body: { error: string; code: string; details?: Record<string, unknown> };
} {
  if (err instanceof TwiggyError) {
    return {
      status: err.status,
      body: { error: err.message, code: err.code, details: err.details },
    };
  }
  console.error("[TwiggyError unexpected]", err);
  return {
    status: 500,
    body: {
      error: err instanceof Error ? err.message : "Internal server error",
      code: "INTERNAL_ERROR",
    },
  };
}
