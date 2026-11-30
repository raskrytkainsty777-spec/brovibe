import { createHash, randomBytes } from "node:crypto";

import { and, eq, gt, isNull, lt } from "drizzle-orm";
import { Hono } from "hono";
import type { MiddlewareHandler } from "hono";
import { MemoryStore, rateLimiter } from "hono-rate-limiter";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";

import type { Config } from "../../config";
import type { AppEnv } from "../../runtime/bindings";
import { adminSessions } from "../../schema";
import { adminError, validateBody } from "../shared/http";
import { clientAddress } from "./request-ip";
import { sessionTokenPattern, loginSchema } from "./validator";

const sessionCookie = "brovibe_session";
const hash = (value: string) =>
  createHash("sha256").update(value).digest("hex");

interface LoginEnv extends AppEnv {
  Variables: { loginAddress: string };
}

type SessionConfig = Pick<
  Config,
  | "adminOrigin"
  | "adminPasswordHash"
  | "adminSessionTtlMs"
  | "adminTrustedProxies"
  | "adminUsername"
>;

export const registerSession = (
  app: Hono<AppEnv>,
  config: SessionConfig,
  limitBody: MiddlewareHandler
) => {
  const cookieOptions = {
    httpOnly: true,
    sameSite: "Strict" as const,
    secure: new URL(config.adminOrigin).protocol === "https:",
    path: "/admin",
  };
  // shortcut: Single-replica login window; use a shared store when adding replicas.
  const attempts = new MemoryStore<LoginEnv>();
  const address = clientAddress(config.adminTrustedProxies);
  const limitLogin = rateLimiter<LoginEnv>({
    // The body limiter may replace the raw request when reading a chunked body.
    keyGenerator: (context) => {
      const key = address(context);
      context.set("loginAddress", key);
      return key;
    },
    limit: 10,
    message: {
      error: {
        code: "login_rate_limited",
        message: "Слишком много попыток. Попробуйте позже.",
      },
    },
    store: attempts,
    windowMs: 60_000,
  });

  const login = new Hono<LoginEnv>();
  login.post(
    "/session",
    limitLogin,
    limitBody,
    validateBody(loginSchema),
    async (context) => {
      const { username, password } = context.req.valid("json");
      if (
        !(await Bun.password.verify(password, config.adminPasswordHash)) ||
        username !== config.adminUsername
      ) {
        adminError(401, "invalid_credentials", "Неверное имя или пароль.");
      }
      attempts.resetKey(context.get("loginAddress"));
      const token = randomBytes(32).toString("base64url");
      const expiresAt = new Date(Date.now() + config.adminSessionTtlMs);
      await context.env.db.transaction(async (tx) => {
        await tx
          .delete(adminSessions)
          .where(lt(adminSessions.expiresAt, new Date()));
        await tx
          .insert(adminSessions)
          .values({ secretHash: hash(token), expiresAt });
      });
      setCookie(context, sessionCookie, token, {
        ...cookieOptions,
        expires: expiresAt,
      });
      return context.json({ username });
    }
  );

  app.route("/", login);
  app.use(limitBody);
  // Routes registered after login require an existing session.
  app.use(async (context, proceed) => {
    const token = getCookie(context, sessionCookie);
    if (!token || !sessionTokenPattern.test(token)) {
      adminError(401, "unauthenticated", "Войдите в панель.");
    }
    const [session] = await context.env.db
      .select({ secretHash: adminSessions.secretHash })
      .from(adminSessions)
      .where(
        and(
          eq(adminSessions.secretHash, hash(token)),
          gt(adminSessions.expiresAt, new Date()),
          isNull(adminSessions.revokedAt)
        )
      );
    if (!session) {
      adminError(
        401,
        "unauthenticated",
        "Срок действия сессии истёк. Войдите снова."
      );
    }
    await proceed();
  });

  app.get("/session", (context) =>
    context.json({ username: config.adminUsername })
  );
  app.delete("/session", async (context) => {
    const token = getCookie(context, sessionCookie);
    if (token) {
      await context.env.db
        .update(adminSessions)
        .set({ revokedAt: new Date() })
        .where(eq(adminSessions.secretHash, hash(token)));
    }
    deleteCookie(context, sessionCookie, cookieOptions);
    return context.body(null, 204);
  });
};
