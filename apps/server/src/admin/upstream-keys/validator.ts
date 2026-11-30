import { z } from "zod";

import { labelSchema, resourceIdSchema } from "../shared/validator";

export const bindConnectorSchema = z.object({ connectorId: resourceIdSchema });

export const createUpstreamKeySchema = bindConnectorSchema.extend({
  name: labelSchema,
  secret: z
    .string()
    .min(1)
    .max(4096)
    .regex(/^[!-~]+$/u),
});
