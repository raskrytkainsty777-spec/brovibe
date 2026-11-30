import { z } from "zod";

import { labelSchema } from "../../admin/shared/validator";

export const createKeySchema = z.strictObject({ name: labelSchema });
