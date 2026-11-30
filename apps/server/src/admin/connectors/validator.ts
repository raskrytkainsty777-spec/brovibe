import { z } from "zod";

import { connectorKinds, connectorNames } from "../../connectors";
import { normalizeUpstreamBaseUrl } from "../../connectors/openai/base-url";
import { upstreamAccountingMode } from "../../schema";
import { labelSchema } from "../shared/validator";

const kindSchema = z.enum(connectorNames);
const endpointSchema = z
  .string()
  .trim()
  .max(2048)
  .transform((value, ctx) => {
    try {
      return normalizeUpstreamBaseUrl(value);
    } catch {
      ctx.addIssue({
        code: "custom",
        message: "Укажите HTTPS-адрес закупочного API.",
      });
      return z.NEVER;
    }
  });
const headerSchema = z
  .string()
  .trim()
  .max(120)
  .regex(/^[!#$%&'*+.^_`|~0-9a-z-]+$/iu)
  .toLowerCase();
const timeoutSchema = z.int().min(1).max(600_000);
const settings = z.object({
  name: labelSchema,
  accountingMode: z.enum(upstreamAccountingMode.enumValues).default("weighted"),
  requestIdHeader: headerSchema.default("x-request-id"),
  weightedUnitsHeader: headerSchema.default("x-weighted-units"),
  weightedUnitsJsonFinal: z.boolean().default(false),
  weightedUnitsSseFinal: z.boolean().default(false),
  headersTimeoutMs: timeoutSchema.default(60_000),
  idleTimeoutMs: timeoutSchema.default(45_000),
});
const differentHeaders = (value: z.infer<typeof settings>) =>
  value.requestIdHeader !== value.weightedUnitsHeader;

export const createConnectorSchema = settings
  .extend({
    kind: kindSchema,
    baseUrl: endpointSchema,
  })
  .refine(differentHeaders)
  .refine(
    ({ kind, accountingMode }) =>
      accountingMode !== "provider" ||
      connectorKinds.some(
        ({ id, supportsBilling }) => id === kind && supportsBilling
      )
  );

export const updateConnectorSchema = settings
  .extend({
    version: z.int().min(1).max(2_147_483_646),
  })
  .strict()
  .refine(differentHeaders);
