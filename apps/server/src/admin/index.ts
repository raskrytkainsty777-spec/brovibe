import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";

import type { Config } from "../config";
import type { AppEnv } from "../runtime/bindings";
import { registerClientKeys } from "./client-keys/routes";
import { registerConnectors } from "./connectors/routes";
import { registerJournal } from "./journal/routes";
import { registerModels } from "./models/routes";
import { registerSession } from "./session/routes";
import { adminError } from "./shared/http";
import { registerUpstreamKeys } from "./upstream-keys/routes";

export const createAdmin = (config: Config) => {
  const app = new Hono<AppEnv>();
  // Require the configured origin for JSON and empty write requests too.
  app.use(async (context, proceed) => {
    context.header("Cache-Control", "no-store");
    if (
      !["GET", "HEAD", "OPTIONS"].includes(context.req.method) &&
      context.req.header("Origin") !== config.adminOrigin
    ) {
      adminError(
        403,
        "invalid_origin",
        "Откройте панель по её настроенному адресу."
      );
    }
    await proceed();
  });
  registerSession(
    app,
    config,
    bodyLimit({
      maxSize: 32 * 1024,
      onError: () =>
        adminError(413, "body_too_large", "Размер формы превышает допустимый."),
    })
  );

  registerConnectors(app);
  registerClientKeys(app);
  registerUpstreamKeys(app, config);
  registerModels(app);
  registerJournal(app, config.adminUsername);
  return app;
};
