import { z } from "zod";

import { labelSchema } from "../shared/validator";

export const createClientKeySchema = z.object({
  ownerLabel: labelSchema,
  name: labelSchema,
});
