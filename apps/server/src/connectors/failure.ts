class UpstreamFailureError extends Error {
  readonly status: number;
  readonly code: string;
  readonly retryAfter: string | undefined;

  constructor(
    status: number,
    code: string,
    message: string,
    retryAfter?: string
  ) {
    super(message);
    this.name = "UpstreamFailureError";
    this.status = status;
    this.code = code;
    this.retryAfter = retryAfter;
  }
}

export { UpstreamFailureError as UpstreamFailure };

export const invalidUpstreamResponse = () =>
  new UpstreamFailureError(
    502,
    "invalid_upstream_response",
    "The upstream returned an invalid response."
  );

export const unavailableUpstream = () =>
  new UpstreamFailureError(
    502,
    "upstream_unavailable",
    "The upstream service is unavailable."
  );

export const upstreamTimeout = () =>
  new UpstreamFailureError(
    504,
    "upstream_timeout",
    "The upstream service timed out."
  );

export const connectionLost = () =>
  new UpstreamFailureError(
    502,
    "upstream_connection_lost",
    "The upstream connection ended before the response was complete."
  );
