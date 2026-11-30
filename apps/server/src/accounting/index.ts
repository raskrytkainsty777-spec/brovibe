import { Decimal } from "decimal.js";

import { tokenCountSchema, usageSchema } from "./validator";

export const Money = Decimal.clone({
  precision: 90,
  rounding: Decimal.ROUND_HALF_UP,
});
const numericLimit = new Money("1e18");
const decimalPattern = /^\d{1,18}(?:\.\d{1,12})?$/u;
export interface TariffSnapshot {
  markupBps: number;
  rateUsd: string;
  weight: string;
}

export interface UsageEvidence {
  inputTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
  weightedUnits?: string;
}

export type AccountingMode = "weighted" | "manual" | "provider";

export const sanitizeUsage = (value: unknown) =>
  usageSchema.safeParse(value).data;

export const finalUsage = (value: unknown): UsageEvidence => {
  const usage = sanitizeUsage(value);
  return {
    inputTokens: usage?.prompt_tokens,
    outputTokens: usage?.completion_tokens,
    totalTokens: usage?.total_tokens,
  };
};

export const monetaryString = (value: Decimal.Value) => {
  const result = new Money(value).toDecimalPlaces(12);
  if (!result.isFinite() || result.isNegative() || result.gte(numericLimit)) {
    throw new RangeError("Amount exceeds the supported range");
  }
  return result.toFixed(12);
};

export const pricePurchase = (purchase: Decimal.Value, markupBps: number) => {
  if (
    !Number.isSafeInteger(markupBps) ||
    markupBps < 0 ||
    new Money(purchase).isNegative()
  ) {
    throw new RangeError("Invalid purchase or markup");
  }
  const purchaseUsd = monetaryString(purchase);
  const clientPriceUsd = monetaryString(
    new Money(purchase).times(new Money(markupBps).div(10_000).plus(1))
  );
  return {
    clientPriceUsd,
    markupUsd: new Money(clientPriceUsd).minus(purchaseUsd).toFixed(12),
    purchaseUsd,
  };
};

export const validateWeightedUnits = (value: string | null) =>
  value && decimalPattern.test(value) ? value : undefined;

export const calculateAccounting = (
  tariff: TariffSnapshot,
  evidence: UsageEvidence,
  mode: AccountingMode = "weighted"
) => {
  const { inputTokens, outputTokens, totalTokens, weightedUnits } = evidence;
  const input = tokenCountSchema.safeParse(inputTokens).data;
  const output = tokenCountSchema.safeParse(outputTokens).data;
  const unknown = {
    accountingStatus: "needs_review" as const,
    clientPriceUsd: null,
    inputTokens: input ?? null,
    markupUsd: null,
    outputTokens: output ?? null,
    purchaseUsd: null,
    source: "unknown" as const,
    weightedUnits: null,
  };

  if (mode !== "weighted") {
    return unknown;
  }

  const reported = validateWeightedUnits(weightedUnits ?? null);
  const total =
    input !== undefined && output !== undefined
      ? new Money(input).plus(output)
      : undefined;
  if (total && totalTokens !== undefined && !total.eq(totalTokens)) {
    return unknown;
  }
  const calculated = total?.times(tariff.weight);
  if (reported !== undefined && calculated && !calculated.eq(reported)) {
    return unknown;
  }
  const units = reported === undefined ? calculated : new Money(reported);
  if (units === undefined) {
    return unknown;
  }
  try {
    return {
      ...unknown,
      ...pricePurchase(
        units.times(tariff.rateUsd).div(1_000_000),
        tariff.markupBps
      ),
      accountingStatus: "known" as const,
      source:
        reported === undefined
          ? ("calculated" as const)
          : ("reported" as const),
      weightedUnits: monetaryString(units),
    };
  } catch (error) {
    if (!(error instanceof RangeError)) {
      throw error;
    }
    return unknown;
  }
};

export const reportedAmounts = (purchaseUsd: string, markupBps: number) => {
  try {
    return pricePurchase(purchaseUsd, markupBps);
  } catch (error) {
    // An unrepresentable receipt stays in review without blocking the batch.
    if (!(error instanceof RangeError)) {
      throw error;
    }
  }
};
