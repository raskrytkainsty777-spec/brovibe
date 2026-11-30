import { expect, test } from "bun:test";

import { modelsQuery, requestsQuery, usageQuery } from "@client/api";
import { Overview } from "@client/features/overview";
import { Requests } from "@client/features/requests";
import { UsageChart } from "@client/features/usage-chart";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";

const portal = (
  prices: (string | null)[],
  view: "overview" | "usage" | "chart" = "usage",
  waitingForReceipt = false
) => {
  const days = Array.from({ length: 30 }, (_, i) => ({
    date: `2026-01-${String(i + 1).padStart(2, "0")}`,
    inputTokens: i < prices.length ? "93" : "0",
    outputTokens: i < prices.length ? "9" : "0",
    requestCount: i < prices.length ? 1 : 0,
    unpricedCount: prices[i] === null && waitingForReceipt ? 1 : 0,
    spendUsd: prices[i] ?? "0",
  }));
  if (view === "chart") {
    return renderToStaticMarkup(<UsageChart days={days} />);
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
      {view === "overview" ? <Overview /> : <Requests />}
    </QueryClientProvider>
  );
};

test("charts sum real daily amounts exactly while history retains each final price", () => {
  const html = portal([
    "0.000000000001",
    "0.000000000010",
    "0.000000000000",
    null,
  ]);
  expect(html).toContain("$0.000000000011<");
  expect(html).toContain("$0.00000000001<");
  expect(html).toContain("$0<");
  expect(html).toContain("Выполняется");
  expect(html).toContain("408<");
});

test("first login shows the reference empty states and real balance", () => {
  const overview = portal([], "overview");
  expect(overview).toContain("Статистика появится после первых запросов");
  expect(overview).toContain('class="big-num">$5<');
  expect(portal([])).toContain("Статистика появится после первого запроса");
  expect(overview).not.toContain('class="bar"');
});

test("the confirmed bars represent all thirty days", () => {
  const html = portal(["0.25", "0.50"], "chart");
  expect(html.match(/class="bar"/gu)).toHaveLength(30);
  expect(html).toContain("$0.25");
  expect(html).toContain("$0.5");
  expect(html).not.toContain("NaN");
});

test("a completed request awaiting a receipt is never shown as free", () => {
  const html = portal([null], "usage", true);
  expect(html).toContain("Ожидается сумма");
  expect(html).toContain("<div>Расход</div><div>—</div>");
  expect(html).toContain('class="c3"');
  expect(html).not.toContain('<td class="num">$0</td>');
});
