import { unavailableUpstream, UpstreamFailure } from "../../connectors/failure";
import { errorSchema } from "./schemas/errors";

const integerHeader = /^\d{1,15}$/u;
const httpDateHeader =
  /^(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun), \d{2} (?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{4} \d{2}:\d{2}:\d{2} GMT$/u;
const periodLimitCode =
  /^(?:daily|weekly|monthly|period)_(?:(?:budget|spend|spending|cost|usage)_)?limit_(?:reached|exceeded)$/u;
const budgetCodes = new Set([
  "account_budget_exceeded",
  "allowance_exhausted",
  "billing_hard_limit_reached",
  "budget_exceeded",
  "insufficient_balance",
  "insufficient_quota",
  "key_limit_reached",
  "spend_limit_exceeded",
  "spending_limit_reached",
]);
const keyCodes = new Set(["invalid_api_key", "key_disabled", "key_revoked"]);
const rateCodes = new Set([
  "rate_limit_exceeded",
  "upstream_rate_limited",
  "model_overloaded",
]);
export const containsCredential = (value: string, secret: string) =>
  !!secret &&
  (value === secret ||
    value.includes(`Bearer ${secret}`) ||
    (secret.length >= 8 && value.includes(secret)));

const validateRetryAfter = (value: string | null) => {
  if (
    value &&
    (integerHeader.test(value) ||
      (httpDateHeader.test(value) && new Date(value).toUTCString() === value))
  ) {
    return value;
  }
};

const reportedErrorCode = (body: unknown) => {
  const error = errorSchema.safeParse(body).data?.error;
  return error?.code ?? error?.type ?? "";
};

export const classifyUpstreamError = (
  status: number,
  body: unknown,
  retryAfter: string | null = null
) => {
  const code = reportedErrorCode(body);
  if (budgetCodes.has(code) || periodLimitCode.test(code)) {
    return new UpstreamFailure(
      503,
      "upstream_budget_exhausted",
      "The upstream service is temporarily unavailable."
    );
  }
  if (keyCodes.has(code) || status === 401 || status === 403) {
    return new UpstreamFailure(
      503,
      "upstream_access_denied",
      "The upstream service is temporarily unavailable."
    );
  }
  if (rateCodes.has(code)) {
    return new UpstreamFailure(
      429,
      "rate_limit_exceeded",
      "Try the request again later.",
      validateRetryAfter(retryAfter)
    );
  }
  if (status === 429) {
    return new UpstreamFailure(
      503,
      "upstream_unavailable",
      "The upstream service is temporarily unavailable."
    );
  }
  if (status >= 300 && status < 400) {
    return new UpstreamFailure(
      502,
      "upstream_redirect",
      "The upstream service redirected the request."
    );
  }
  if (status === 400 || status === 422) {
    return new UpstreamFailure(
      400,
      "invalid_request_error",
      "The upstream rejected the chat parameters."
    );
  }
  if (status === 404 && code === "model_not_found") {
    return new UpstreamFailure(
      404,
      "model_not_found",
      "The model is unavailable."
    );
  }
  return unavailableUpstream();
};
