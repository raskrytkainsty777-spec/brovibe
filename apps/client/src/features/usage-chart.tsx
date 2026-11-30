import type { RequestRow, UsageDay } from "@client/api";
import { Decimal } from "decimal.js";

import { digits, usd } from "@/lib/format";

const Money = Decimal.clone({ precision: 48 });
const shortDay = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
const axisNumber = new Intl.NumberFormat("ru-RU", {
  maximumSignificantDigits: 3,
  notation: "compact",
});
export const dayLabel = (date: string) =>
  shortDay.format(new Date(`${date}T00:00:00Z`));

export const metrics = {
  spend: "Расход",
  requests: "Запросов",
  tokens: "Токенов",
};
export type Metric = keyof typeof metrics;

export const metricTotal = (days: UsageDay[], metric: Metric) => {
  if (metric === "spend") {
    let spend = new Money(0);
    for (const day of days) {
      spend = spend.plus(day.spendUsd);
    }
    if (spend.isZero() && days.some((day) => day.unpricedCount > 0)) {
      return "—";
    }
    return usd(spend.toFixed(spend.decimalPlaces()));
  }
  let count = 0n;
  for (const day of days) {
    count +=
      metric === "requests"
        ? BigInt(day.requestCount)
        : BigInt(day.inputTokens) + BigInt(day.outputTokens);
  }
  return digits.format(count);
};

export const modelSpend = (rows: RequestRow[]) => {
  const totals = new Map<string, Decimal>();
  for (const row of rows) {
    if (row.priceUsd !== null) {
      totals.set(
        row.model,
        (totals.get(row.model) ?? new Money(0)).plus(row.priceUsd)
      );
    }
  }
  return [...totals].toSorted((a, b) => b[1].comparedTo(a[1]));
};

const scaleLabel = (value: number) =>
  value > 0 && value < 0.001
    ? value.toExponential(1)
    : axisNumber.format(value);

export const SpendBars = ({
  days,
  max,
  height,
}: {
  days: UsageDay[];
  max: number;
  height: number;
}) => (
  <ul className="bars usage-bars" style={{ height }}>
    {days.map((day) => {
      const value = Number(day.spendUsd);
      const pending = day.unpricedCount > 0;
      const confirmed = usd(day.spendUsd);
      let charge = confirmed;
      if (pending) {
        charge = value ? `${confirmed} · частичный расход` : "Ожидается сумма";
      }
      const label = `${dayLabel(day.date)} · ${charge}`;
      return (
        <li className="bar" key={day.date} title={label}>
          <span className="sr-only">{label}</span>
          <i
            className={pending && value === 0 ? "c3" : "c1"}
            style={{
              height:
                pending && value === 0 ? 3 : Math.round((value * height) / max),
            }}
          />
        </li>
      );
    })}
  </ul>
);

export const UsageChart = ({ days }: { days: UsageDay[] }) => {
  const max = Math.max(0, ...days.map((day) => Number(day.spendUsd)));
  const maxTick = max ? max * 1.15 : 1;
  const axisDays = [
    ...new Set([days[0], days[Math.floor(days.length / 2)], days.at(-1)]),
  ];

  return (
    <>
      <div className="usage-chart-heading">
        <h3>Расход по дням, USD</h3>
        <div className="legend">
          <span>
            <i className="c1" /> Подтверждённый расход
          </span>
          {days.some((day) => day.unpricedCount > 0) && (
            <span>
              <i className="c3" /> Ожидается сумма
            </span>
          )}
        </div>
      </div>
      <div className="chart">
        <div aria-hidden="true" className="chart__y">
          {[maxTick, (maxTick * 2) / 3, maxTick / 3, 0].map((tick) => (
            <span key={tick}>{scaleLabel(tick)}</span>
          ))}
        </div>
        <div style={{ flex: "1 1 auto", minWidth: 0 }}>
          <SpendBars days={days} height={200} max={maxTick} />
          <div aria-hidden="true" className="chart__x">
            {axisDays.map(
              (day) => day && <span key={day.date}>{dayLabel(day.date)}</span>
            )}
          </div>
        </div>
      </div>
      <span className="sr-only">
        Вертикальная ось — USD. Горизонтальная ось — дни в UTC.
      </span>
    </>
  );
};
