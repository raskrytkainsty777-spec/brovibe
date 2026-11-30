import type { Database } from "../db";

export interface AppEnv {
  Bindings: {
    db: Database;
    server?: Pick<Bun.Server<undefined>, "requestIP">;
  };
}
