import { classifyUpstreamError } from "../../protocol/openai/errors";
import type { ConnectorOptions } from "../contracts";
import { UpstreamFailure, upstreamTimeout } from "../failure";
import { readJson } from "../http-json";

export const hasMediaType = (response: Response, type: string) =>
  response.headers
    .get("content-type")
    ?.split(";", 1)[0]
    ?.trim()
    .toLowerCase() === type;

export class UpstreamExchange {
  private readonly config: ConnectorOptions;
  private readonly controller = new AbortController();
  private readonly signal: AbortSignal;

  constructor(config: ConnectorOptions, signals: AbortSignal[]) {
    this.config = config;
    this.signal = AbortSignal.any([this.controller.signal, ...signals]);
  }

  abort() {
    this.controller.abort();
  }

  async run<T>(timeoutMs: number, operation: () => Promise<T>): Promise<T> {
    this.signal.throwIfAborted();
    const timer = setTimeout(
      () => this.controller.abort(upstreamTimeout()),
      timeoutMs
    );
    try {
      return await operation();
    } catch (error) {
      if (
        this.signal.aborted &&
        this.signal.reason instanceof UpstreamFailure
      ) {
        throw this.signal.reason;
      }
      throw error;
    } finally {
      clearTimeout(timer);
    }
  }

  async open(
    path: "models" | "chat/completions",
    secret: string,
    body?: string,
    stream = false
  ) {
    const headers = new Headers({
      accept: stream
        ? "text/event-stream, application/json"
        : "application/json",
      authorization: `Bearer ${secret}`,
    });
    if (body !== undefined) {
      headers.set("content-type", "application/json");
    }
    return await this.run(this.config.headersTimeoutMs, () =>
      fetch(`${this.config.baseUrl}/${path}`, {
        body,
        headers,
        method: body === undefined ? "GET" : "POST",
        redirect: "manual",
        signal: this.signal,
        timeout: false,
      })
    );
  }

  async json(response: Response, limit: number) {
    return await this.run(this.config.idleTimeoutMs, () =>
      readJson(response.body, limit)
    );
  }
}

export const upstreamFailure = async (
  response: Response,
  exchange: UpstreamExchange
) => {
  let body: unknown;
  if (hasMediaType(response, "application/json") && response.status >= 400) {
    body = await exchange.json(response, 64 * 1024).catch(() => false);
  }
  return classifyUpstreamError(
    response.status,
    body,
    response.headers.get("retry-after")
  );
};
