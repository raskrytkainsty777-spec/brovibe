import {
  connectionLost,
  invalidUpstreamResponse,
  UpstreamFailure,
} from "../connectors/failure";

export const noUpstream = () =>
  new UpstreamFailure(
    503,
    "upstream_not_configured",
    "No upstream connection is active."
  );
export const noModel = () =>
  new UpstreamFailure(404, "model_not_found", "The model is unavailable.");
export const billingUnavailable = () =>
  new UpstreamFailure(
    503,
    "billing_unavailable",
    "The gateway could not record the final charge."
  );
export const noClient = () =>
  new UpstreamFailure(
    401,
    "invalid_api_key",
    "A valid BroVibe API key is required."
  );
export const shuttingDown = () =>
  new UpstreamFailure(503, "server_shutdown", "The gateway is shutting down.");

export const errorBody = (error: UpstreamFailure) => {
  const types: Record<number, string> = {
    400: "invalid_request_error",
    401: "authentication_error",
    404: "invalid_request_error",
    413: "invalid_request_error",
    429: "rate_limit_error",
  };
  return {
    error: {
      code: error.code,
      message: error.message,
      param: null,
      type: types[error.status] ?? "api_error",
    },
  };
};

export const errorResponse = (error: UpstreamFailure, localId?: string) => {
  const headers = new Headers({ "Cache-Control": "no-store" });
  if (localId) {
    headers.set("X-Request-Id", localId);
  }
  if (error.status === 401) {
    headers.set("WWW-Authenticate", "Bearer");
  }
  if (error.retryAfter) {
    headers.set("Retry-After", error.retryAfter);
  }
  return Response.json(errorBody(error), { headers, status: error.status });
};

export const transportError = (error: unknown) => {
  if (error instanceof UpstreamFailure) {
    return error;
  }
  if (error instanceof SyntaxError || error instanceof RangeError) {
    return invalidUpstreamResponse();
  }
  return connectionLost();
};

export const requestOutcome = (
  error: UpstreamFailure,
  client: AbortSignal,
  shutdown: AbortSignal | undefined,
  streaming = false
) => {
  if (shutdown?.aborted) {
    return { delivery: "interrupted" as const, error: shuttingDown() };
  }
  if (client.aborted) {
    return {
      delivery: "cancelled" as const,
      error: new UpstreamFailure(
        499,
        "client_cancelled",
        "The client closed the connection."
      ),
    };
  }
  const interrupted =
    streaming &&
    ["upstream_connection_lost", "upstream_timeout"].includes(error.code);
  return {
    delivery: interrupted ? ("interrupted" as const) : ("failed" as const),
    error,
  };
};
