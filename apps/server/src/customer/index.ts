import { Hono } from "hono";

import { adminError } from "../admin/shared/http";
import type { Config } from "../config";
import { registerCustomerCatalog } from "./catalog/routes";
import type { CustomerEnv } from "./env";
import { registerCustomerKeys } from "./keys/routes";
import { registerCustomerSession } from "./session/routes";
import { registerCustomerUsage } from "./usage/routes";

export const createCustomer = (config: Config) => {
  const app = new Hono<CustomerEnv>();
  app.use(async (context, next) => {
    context.header("Cache-Control", "no-store");
    if (
      !["GET", "HEAD", "OPTIONS"].includes(context.req.method) &&
      context.req.header("Origin") !== config.adminOrigin
    ) {
      adminError(
        403,
        "invalid_origin",
        "Откройте кабинет по его настроенному адресу."
      );
    }
    return await next();
  });
  registerCustomerSession(app, config);
  registerCustomerKeys(app);
  registerCustomerCatalog(app);
  registerCustomerUsage(app);
  return app;
};
