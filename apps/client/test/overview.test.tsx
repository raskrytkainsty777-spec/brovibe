import { expect, test } from "bun:test";

import { modelsQuery, requestsQuery, usageQuery } from "@client/api";
import { Overview } from "@client/features/overview";
import { UsageChart } from "@client/features/usage-chart";
import type { Metric } from "@client/features/usage-chart";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";

const overview = (
  prices: (string | null)[],
  waitingForReceipt = false,
  metric?: Metric
) => {
  const days = Array.from({ length: 30 }, (_, i) => ({
    date: `2026-01-${String(i + 1).padStart(2, "0")}`,
    inputTokens: i < prices.length ? "93" : "0",
    outputTokens: i < prices.length ? "9" : "0",
    requestCount: i < prices.length ? 1 : 0,
    unpricedCount: prices[i] === null && waitingForReceipt ? 1 : 0,
    spendUsd: prices[i] ?? "0",
  }));
  if (metric) {
    return renderToStaticMarkup(<UsageChart days={days} metric={metric} />);
  }
  const client = new QueryClient();
  client.setQueryData(modelsQuery.queryKey, []);
  client.setQueryData(usageQuery.queryKey, {
    balanceUsd: "5",
    unpricedCount: waitingForReceipt
      ? prices.filter((price) => price === null).length
      : 0,
    inputTokens: "0",
    outputTokens: "0",
    requestCount: prices.length,
    spendUsd: "0",
    daily: days,
  });
  client.setQueryData(requestsQuery().queryKey, {
    pages: [
      {
        items: prices.map((price, i) => ({
          deliveryStatus:
            price === null && !waitingForReceipt ? "in_progress" : "completed",
          id: String(i),
          inputTokens: null,
          keyName: "Test",
          model: "example",
          outputTokens: null,
          priceUsd: price,
          startedAt: "2026-01-02T00:00:00.000Z",
        })),
        nextCursor: null,
      },
    ],
    pageParams: [null],
  });
  return renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <Overview />
    </QueryClientProvider>
  );
};

test("charts sum real daily amounts exactly while history retains each final price", () => {
  const prices = ["0.000000000001", "0.000000000010", "0.000000000000", null];
  const html = overview(prices);
  expect(html).toContain("$0.000000000011<");
  expect(html).toContain("$0.00000000001<");
  expect(html).toContain("$0<");
  expect(html).toContain("Выполняется");
  expect(html).toContain("408<");
  expect(html).not.toContain("На сверке");
});

test("first login offers three metrics and a single chart with thirty genuine zero days", () => {
  const html = overview([]);
  expect(html).toContain("За этот период запросов нет");
  expect(html.match(/class="usage-plot"/gu)).toHaveLength(1);
  expect(html.match(/class="usage-zero"/gu)).toHaveLength(1);
  expect(html).toContain('max="29"');
  expect(html).not.toContain('class="usage-area"');
  expect(html).toContain("Расходы</span>");
  expect(html).toContain("Токены</span>");
  expect(html.match(/class="usage-value"/gu)).toHaveLength(3);
  expect(html.match(/class="usage-guide"/gu)).toHaveLength(5);
  expect(html).toContain("<span>4</span>");
  expect(html).not.toContain("NaN");
});

test("a completed request awaiting a receipt is never shown as free", () => {
  const html = overview([null], true);
  expect(html).toContain("Ожидается сумма");
  const spend = overview([null], true, "spend");
  expect(spend).toContain('class="usage-pending"');
  expect(html).not.toContain('class="usage-value">$0');
});

test("daily activity uses gradients for the confirmed area, line and both token series", () => {
  const html = overview(["0.25", "0.50"]);
  expect(html).toMatch(/class="usage-area" fill="url\(#[^"]+-area\)"/u);
  expect(html).toMatch(/class="usage-line" stroke="url\(#[^"]+-stroke\)"/u);
  const tokens = overview(["0.25", "0.50"], false, "tokens");
  expect(tokens).toMatch(/<rect fill="url\(#[^"]+-input\)"/u);
  expect(tokens).toMatch(/<rect fill="url\(#[^"]+-output\)"/u);
});

test("a missing supplier receipt separates two confirmed spend segments", () => {
  const html = overview(["0.24", "0.12", null, "0.35"], true, "spend");
  expect(html.match(/class="usage-area"/gu)).toHaveLength(2);
  expect(html.match(/class="usage-pending"/gu)).toHaveLength(1);
});
