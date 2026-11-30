import { zValidator } from "@hono/zod-validator";
import { HTTPException } from "hono/http-exception";
import type { ZodType } from "zod";

export const validateJson = <Schema extends ZodType>(
  schema: Schema,
  invalid: () => Response,
  malformed = invalid
) => {
  const middleware = zValidator("json", schema, (result) => {
    if (!result.success) {
      return invalid();
    }
  });
  const withErrorResponse: typeof middleware = async (context, next) => {
    try {
      return await middleware(context, next);
    } catch (error) {
      // Hono rejects malformed JSON before calling the Zod result hook.
      if (
        error instanceof HTTPException &&
        error.status === 400 &&
        !error.res
      ) {
        return malformed();
      }
      throw error;
    }
  };
  return withErrorResponse;
};
