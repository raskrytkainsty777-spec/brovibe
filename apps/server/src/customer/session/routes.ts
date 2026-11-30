import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

import { and, eq, gt, lte } from "drizzle-orm";
import type { Context, Hono } from "hono";
import { rateLimiter } from "hono-rate-limiter";
import { bodyLimit } from "hono/body-limit";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";

import { clientAddress } from "../../admin/session/request-ip";
import { sessionTokenPattern } from "../../admin/session/validator";
import { adminError, validateBody } from "../../admin/shared/http";
import type { Config } from "../../config";
import { customers, customerSessions } from "../../schema";
import type { CustomerEnv } from "../env";
import { loginSchema, signupSchema } from "./validator";

const cookieName = "brovibe_customer_session";
const hash = (value: string) => createHash("sha256").update(value).digest();
const publicAccount = { id: customers.id, email: customers.email };
type Account = CustomerEnv["Variables"]["customer"];
type SessionConfig = Pick<
  Config,
  | "adminOrigin"
  | "adminSessionTtlMs"
  | "adminTrustedProxies"
  | "customerInviteCode"
>;

export const registerCustomerSession = (
  app: Hono<CustomerEnv>,
  config: SessionConfig
) => {
  const cookieOptions = {
    httpOnly: true,
    sameSite: "Strict" as const,
    secure: new URL(config.adminOrigin).protocol === "https:",
    path: "/cabinet/api",
  };
  const limitBody = bodyLimit({
    maxSize: 32 * 1024,
    onError: () =>
      adminError(413, "body_too_large", "Размер формы превышает допустимый."),
  });
  const limitAttempts = rateLimiter<CustomerEnv>({
    keyGenerator: clientAddress(config.adminTrustedProxies),
    limit: 10,
    windowMs: 60_000,
    message: {
      error: {
        code: "login_rate_limited",
        message: "Слишком много попыток. Попробуйте позже.",
      },
    },
  });
  // Verify unknown accounts with the same password hashing cost.
  const fallbackHash = Bun.password.hashSync(
    randomBytes(32).toString("hex"),
    "argon2id"
  );
  const startSession = async (
    context: Context<CustomerEnv>,
    account: Account | { email: string; passwordHash: string },
    status: 200 | 201
  ) => {
    const token = randomBytes(32).toString("base64url");
    const expiresAt = new Date(Date.now() + config.adminSessionTtlMs);
    const customer = await context.env.db.transaction(async (tx) => {
      let existing: Account | undefined;
      if ("id" in account) {
        existing = account;
      } else {
        [existing] = await tx
          .insert(customers)
          .values(account)
          .onConflictDoNothing({ target: customers.email })
          .returning(publicAccount);
        if (!existing) {
          adminError(
            409,
            "email_registered",
            "Этот адрес уже зарегистрирован."
          );
        }
      }
      await tx
        .delete(customerSessions)
        .where(lte(customerSessions.expiresAt, new Date()));
      await tx.insert(customerSessions).values({
        secretHash: hash(token).toString("hex"),
        customerId: existing.id,
        expiresAt,
      });
      return existing;
    });
    setCookie(context, cookieName, token, {
      ...cookieOptions,
      expires: expiresAt,
    });
    return context.json(customer, status);
  };

  app.post(
    "/signup",
    limitAttempts,
    limitBody,
    validateBody(signupSchema),
    async (context) => {
      const { email, password, inviteCode } = context.req.valid("json");
      if (!config.customerInviteCode) {
        adminError(403, "registration_closed", "Регистрация пока закрыта.");
      }
      if (!timingSafeEqual(hash(inviteCode), hash(config.customerInviteCode))) {
        adminError(403, "invalid_invite", "Неверный код приглашения.");
      }
      const passwordHash = await Bun.password.hash(password, "argon2id");
      return startSession(context, { email, passwordHash }, 201);
    }
  );
  app.post(
    "/session",
    limitAttempts,
    limitBody,
    validateBody(loginSchema),
    async (context) => {
      const { email, password } = context.req.valid("json");
      const [customer] = await context.env.db
        .select({ ...publicAccount, passwordHash: customers.passwordHash })
        .from(customers)
        .where(eq(customers.email, email));
      const matches = await Bun.password.verify(
        password,
        customer?.passwordHash ?? fallbackHash
      );
      if (!customer || !matches) {
        adminError(401, "invalid_credentials", "Неверный адрес или пароль.");
      }
      return startSession(
        context,
        { id: customer.id, email: customer.email },
        200
      );
    }
  );

  app.use(limitBody);
  app.use(async (context, next) => {
    const token = getCookie(context, cookieName);
    if (!token || !sessionTokenPattern.test(token)) {
      adminError(401, "unauthenticated", "Войдите в кабинет.");
    }
    const [customer] = await context.env.db
      .select(publicAccount)
      .from(customerSessions)
      .innerJoin(customers, eq(customers.id, customerSessions.customerId))
      .where(
        and(
          eq(customerSessions.secretHash, hash(token).toString("hex")),
          gt(customerSessions.expiresAt, new Date())
        )
      );
    if (!customer) {
      adminError(
        401,
        "unauthenticated",
        "Срок действия сессии истёк. Войдите снова."
      );
    }
    context.set("customer", customer);
    return await next();
  });
  app.get("/session", (context) => context.json(context.get("customer")));
  app.delete("/session", async (context) => {
    const token = getCookie(context, cookieName);
    if (token) {
      await context.env.db
        .delete(customerSessions)
        .where(eq(customerSessions.secretHash, hash(token).toString("hex")));
    }
    deleteCookie(context, cookieName, cookieOptions);
    return context.body(null, 204);
  });
};
