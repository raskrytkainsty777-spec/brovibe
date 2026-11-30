import path from "node:path";

import { serveStatic } from "@hono/bun";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { secureHeaders } from "hono/secure-headers";

import type { BillingConnection } from "../accounting/reconciliation";
import { createAdmin } from "../admin";
import type { Config } from "../config";
import { createConnector } from "../connectors";
import { createCustomer } from "../customer";
import { createGateway } from "../gateway";
import type { AppEnv } from "./bindings";
import { assertReady } from "./readiness";

const adminRoot = path.resolve(import.meta.dir, "../../../admin/dist");
const customerRoot = path.resolve(import.meta.dir, "../../../client/dist");

const panelHeaders = secureHeaders({
  // TLS is terminated by the public proxy, which owns the HSTS policy.
  strictTransportSecurity: false,
  xFrameOptions: "DENY",
  contentSecurityPolicy: {
    defaultSrc: ["'self'"],
    styleSrc: ["'self'", "'unsafe-inline'"],
    imgSrc: ["'self'", "data:"],
    frameAncestors: ["'none'"],
    baseUri: ["'none'"],
    formAction: ["'self'"],
  },
});

export const createApp = (
  config: Config,
  shutdown: AbortSignal,
  settleCharge: (connection: BillingConnection) => Promise<void>
) => {
  const app = new Hono<AppEnv>();
  for (const prefix of ["/admin", "/cabinet"]) {
    app.use(`${prefix}/*`, async (context, next) => {
      context.header("Cache-Control", "no-store");
      await panelHeaders(context, next);
    });
  }
  // oxlint-disable-next-line promise/prefer-await-to-callbacks -- Hono registers an error handler.
  app.onError((error, context) => {
    if (error instanceof HTTPException) {
      return error.getResponse();
    }
    // Driver and upstream errors can contain credentials or request data.
    process.stderr.write("Ошибка обработки HTTP-запроса.\n");
    return context.json(
      {
        error: {
          message: "Внутренняя ошибка сервиса.",
          type: "server_error",
          code: "internal_error",
        },
      },
      500
    );
  });
  app.get("/health/ready", async (context) => {
    if (shutdown.aborted) {
      return context.json({ status: "unavailable" }, 503);
    }
    try {
      await assertReady(context.env.db);
      return context.json({ status: "ready" });
    } catch {
      return context.json({ status: "unavailable" }, 503);
    }
  });
  app.route("/admin/api", createAdmin(config));
  app.route("/cabinet/api", createCustomer(config));
  app.route(
    "/v1",
    createGateway(
      {
        connect: createConnector,
        decryptCredential: config.decryptCredential,
        settleCharge,
      },
      shutdown
    )
  );
  app.get("/", (context) => context.redirect("/cabinet/"));
  app.get("/cabinet", (context) => context.redirect("/cabinet/"));
  app.get("/cabinet/", serveStatic({ path: "index.html", root: customerRoot }));
  app.get(
    "/cabinet/assets/*",
    serveStatic({
      root: customerRoot,
      rewriteRequestPath: (requestPath) => requestPath.slice("/cabinet".length),
    })
  );
  app.get("/admin", serveStatic({ path: "index.html", root: adminRoot }));
  app.get(
    "/admin/assets/*",
    serveStatic({
      root: adminRoot,
      rewriteRequestPath: (requestPath) => requestPath.slice("/admin".length),
    })
  );
  return app;
};
