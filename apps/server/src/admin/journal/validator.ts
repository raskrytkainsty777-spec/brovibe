import { z } from "zod";

import {
  firstQueryValues,
  pagination,
  utcTimestamp,
} from "../../journal/validator";
import {
  accountingSource,
  accountingStatus,
  deliveryStatus,
} from "../../schema";
import {
  moneySchema,
  evidenceSchema,
  textFieldSchema,
} from "../shared/validator";

const filters = z.object({
  from: utcTimestamp.optional(),
  to: utcTimestamp.optional(),
  clientKeyId: z.uuid().optional(),
  modelId: z.uuid().optional(),
  deliveryStatus: z.enum(deliveryStatus.enumValues).optional(),
  accountingStatus: z.enum(accountingStatus.enumValues).optional(),
  source: z.enum(accountingSource.enumValues).optional(),
});
export const journalFilterSchema = z.preprocess(firstQueryValues, filters);
export type JournalFilters = z.infer<typeof journalFilterSchema>;
export const journalPageSchema = z.preprocess(
  firstQueryValues,
  pagination.extend(filters.shape)
);

export const resolutionSchema = z.object({
  version: z.int().min(0).max(2_147_483_646),
  cost: moneySchema,
  evidence: evidenceSchema,
  reference: textFieldSchema(512),
});
