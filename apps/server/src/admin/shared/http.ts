import { zValidator } from "@hono/zod-validator";
import { HTTPException } from "hono/http-exception";
import type { ZodType } from "zod";

import { validateJson } from "../../runtime/validation";
import { resourceParamSchema } from "./validator";

type AdminErrorStatus = 400 | 401 | 403 | 404 | 409 | 413;

export const adminError: (
  status: AdminErrorStatus,
  code: string,
  message: string
) => never = (status, code, message) => {
  throw new HTTPException(status, {
    res: Response.json(
      { error: { code, message } },
      { status, headers: { "Cache-Control": "no-store" } }
    ),
  });
};

export const validateBody = <Schema extends ZodType>(schema: Schema) =>
  validateJson(schema, () =>
    adminError(400, "invalid_input", "Проверьте значения полей формы.")
  );

export const validateId = zValidator("param", resourceParamSchema, (result) => {
  if (!result.success) {
    adminError(400, "invalid_input", "Неверный идентификатор.");
  }
});

export const requireRow = <T>(row: T | undefined): T => {
  if (row === undefined) {
    adminError(404, "not_found", "Запись не найдена.");
  }
  return row;
};
