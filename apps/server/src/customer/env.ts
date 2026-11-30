import type { AppEnv } from "../runtime/bindings";

export interface CustomerEnv extends AppEnv {
  Variables: { customer: { id: string; email: string } };
}
