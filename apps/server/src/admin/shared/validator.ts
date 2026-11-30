import { z } from "zod";

export const textFieldSchema = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine((value) => !value.includes("\u0000"));

export const labelSchema = textFieldSchema(160);
export const moneySchema = z
  .string()
  .regex(/^(?:0|[1-9]\d{0,17})(?:\.\d{1,12})?$/u);
export const evidenceSchema = textFieldSchema(2000);

export const resourceIdSchema = z.uuid();

export const resourceParamSchema = z.object({ id: resourceIdSchema });
