import { isUtf8 } from "node:buffer";
import { createHash } from "node:crypto";

import { and, eq, isNull } from "drizzle-orm";
import { Hono } from "hono";
import { rateLimiter } from "hono-rate-limiter";
import { bearerAuth } from "hono/bearer-auth";
import { bodyLimit } from "hono/body-limit";
import { createMiddleware } from "hono/factory";

import { UpstreamFailure } from "../connectors/failure";
import { chatInput } from "../protocol/openai/schemas/chat-input";
import type { AppEnv } from "../runtime/bindings";
import { validateJson } from "../runtime/validation";
import { clientKeys } from "../schema";
import { listModels } from "./catalog";
import { proxyCompletion } from "./completion";
import { errorResponse, noClient, shuttingDown } from "./errors";
import type { GatewayOptions } from "./options";
import { registerChat } from "./routing";

interface GatewayEnv extends AppEnv {
  Variables: { clientKeyDigest: string; clientKeyId: string };
}

const maxChatBody = 1024 * 1024;
const unauthorized = () => errorResponse(noClient());
const payloadTooLarge = () =>
  errorResponse(
    new UpstreamFailure(413, "body_too_large", "The chat request is too large.")
  );
const invalidRequest = (message: string) =>
  errorResponse(new UpstreamFailure(400, "invalid_request_error", message));

const malformedChat = () =>
  invalidRequest("The chat request must contain valid JSON.");
const validateChat = validateJson(
  chatInput,
  () =>
    invalidRequest(
      "The chat request contains invalid or unsupported parameters."
    ),
  malformedChat
);
const decodeChatBody = createMiddleware<GatewayEnv>(async (context, next) => {
  try {
    // Native JSON decoding replaces invalid UTF-8. Check cached bytes before parsing.
    if (!isUtf8(await context.req.bytes())) {
      return malformedChat();
    }
  } catch {
    return malformedChat();
  }
  return await next();
});

const readApiKey = bearerAuth<GatewayEnv>({
  noAuthenticationHeader: { message: unauthorized },
  invalidAuthenticationHeader: { message: unauthorized },
  invalidToken: { message: unauthorized },
  verifyToken(token, context) {
    if (token.length > 256) {
      return false;
    }
    const digest = createHash("sha256").update(token).digest("hex");
    context.set("clientKeyDigest", digest);
    return true;
  },
});

export const createGateway = (
  config: GatewayOptions,
  shutdown?: AbortSignal
) => {
  const app = new Hono<GatewayEnv>();
  app.use(async (_context, next) => {
    if (shutdown?.aborted) {
      return errorResponse(shuttingDown());
    }
    return await next();
  });
  // shortcut: Per-key windows are local to one replica; share the store when adding replicas.
  // Count the digest before looking up the live key in PostgreSQL.
  const limit = rateLimiter<GatewayEnv>({
    windowMs: 1000,
    limit: 100,
    keyGenerator: (context) => context.get("clientKeyDigest"),
    standardHeaders: false,
    handler: () =>
      errorResponse(
        new UpstreamFailure(
          429,
          "rate_limit_exceeded",
          "Too many requests for this API key.",
          "1"
        )
      ),
  });
  const authenticate = createMiddleware<GatewayEnv>(async (context, next) => {
    const digest = context.get("clientKeyDigest");
    const [client] = await context.env.db
      .select({ id: clientKeys.id })
      .from(clientKeys)
      .where(
        and(eq(clientKeys.secretHash, digest), isNull(clientKeys.revokedAt))
      )
      .limit(1);
    if (!client) {
      return unauthorized();
    }
    context.set("clientKeyId", client.id);
    return await next();
  });

  app.get("/models", readApiKey, limit, authenticate, async (context) => {
    const catalog = await listModels(
      context.env.db,
      config,
      context.req.raw.signal,
      shutdown
    );
    if (catalog instanceof UpstreamFailure) {
      return errorResponse(catalog);
    }
    return context.json({ data: catalog, object: "list" }, 200, {
      "Cache-Control": "no-store",
    });
  });

  app.post(
    "/chat/completions",
    readApiKey,
    limit,
    authenticate,
    bodyLimit({ maxSize: maxChatBody, onError: payloadTooLarge }),
    decodeChatBody,
    validateChat,
    async (context) => {
      const { db } = context.env;
      const chat = context.req.valid("json");
      const accepted = await registerChat(db, context.get("clientKeyId"), chat);
      if (accepted instanceof UpstreamFailure) {
        return errorResponse(accepted);
      }
      return await proxyCompletion({
        accepted,
        chat,
        client: context.req.raw.signal,
        config,
        db,
        shutdown,
      });
    }
  );

  return app;
};
