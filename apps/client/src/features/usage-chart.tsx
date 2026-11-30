import type { UsageDay } from "@client/api";
import { Decimal } from "decimal.js";
import { useId, useState } from "react";

import { digits, usd } from "@/lib/format";

const Money = Decimal.clone({ precision: 48 });
const shortDay = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
const axisNumber = new Intl.NumberFormat("ru-RU", {
  notation: "compact",
  maximumSignificantDigits: 3,
});
export const dayLabel = (date: string) =>
  shortDay.format(new Date(`${date}T00:00:00Z`));

export const metrics = {
  requests: "Запросы",
  spend: "Расходы",
  tokens: "Токены",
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

const valuesForDay = (day: UsageDay, metric: Metric) => {
  if (metric === "tokens") {
    return [Number(day.inputTokens), Number(day.outputTokens)];
  }
  return [metric === "spend" ? Number(day.spendUsd) : day.requestCount, 0];
};

const pointDetail = (day: UsageDay, metric: Metric) => {
  if (metric === "tokens") {
    return `Вход ${digits.format(BigInt(day.inputTokens))} · Выход ${digits.format(BigInt(day.outputTokens))}`;
  }
  if (metric === "spend" && day.unpricedCount > 0) {
    return new Money(day.spendUsd).isZero()
      ? "Ожидается сумма"
      : `${usd(day.spendUsd)} · частичный расход`;
  }
  return metric === "spend"
    ? usd(day.spendUsd)
    : digits.format(day.requestCount);
};

const scaleLabel = (value: number) =>
  value > 0 && value < 0.001
    ? value.toExponential(1)
    : axisNumber.format(value);

const axisTicks = (max: number, metric: Metric) => {
  const range = max || (metric === "spend" ? 1 : 4);
  const rawTick = metric === "spend" ? range / 4 : Math.max(1, range / 4);
  const base = 10 ** Math.floor(Math.log10(rawTick));
  const tick =
    [1, 2, 2.5, 5, 10]
      .map((n) => n * base)
      .find(
        (n) => n >= rawTick && (metric === "spend" || Number.isInteger(n))
      ) ?? 10 * base;
  const tickCount = Math.ceil(range / tick);
  return Array.from(
    { length: tickCount + 1 },
    (_, i) => (tickCount - i) * tick
  );
};

const confirmedSegments = (
  length: number,
  awaiting: (index: number) => boolean
) => {
  // A missing receipt breaks the line until the supplier confirms its cost.
  const segments: number[][] = [];
  let segment: number[] = [];
  for (let i = 0; i < length; i += 1) {
    if (awaiting(i)) {
      segment = [];
    } else {
      if (segment.length === 0) {
        segments.push(segment);
      }
      segment.push(i);
    }
  }
  return segments;
};

export const UsageChart = ({
  days,
  metric,
}: {
  days: UsageDay[];
  metric: Metric;
}) => {
  const gradientId = useId();
  const paint = (kind: string) => `url(#${gradientId}-${kind})`;
  const [selected, setSelected] = useState<number | null>(null);
  const data = days.map((day) => valuesForDay(day, metric));
  const max = Math.max(0, ...data.map(([a, b]) => a + b));
  const ticks = axisTicks(max, metric);
  const [top] = ticks;
  const index = Math.min(selected ?? days.length - 1, days.length - 1);
  const step = 100 / days.length;
  const x = (i: number) => step * (i + 0.5);
  const y = (value: number) => 98 - (value / top) * 96;
  const awaiting = (i: number) =>
    metric === "spend" && days[i].unpricedCount > 0 && data[i][0] === 0;
  const hasGap = data.some((_, i) => awaiting(i));
  const segments =
    metric !== "tokens" && max > 0
      ? confirmedSegments(days.length, awaiting)
      : [];
  const last = days.length - 1;
  const tickIndices = [
    ...new Set([0, Math.round(last / 3), Math.round((2 * last) / 3), last]),
  ];
  const unit = metric === "spend" ? "USD" : metrics[metric].toLowerCase();
  const date = dayLabel(days[index].date);
  const detail = pointDetail(days[index], metric);
  const pointX = x(index);
  const pending = awaiting(index);
  const pointY = pending ? 50 : y(data[index][0] + data[index][1]);
  const anchor = { left: `${pointX}%`, top: `${pointY}%` };

  return (
    <figure className="usage-figure" aria-label={`${metrics[metric]} по дням`}>
      {(metric === "tokens" || hasGap) && (
        <figcaption className="usage-legend">
          {metric === "tokens" && (
            <>
              <span>
                <i />
                Вход
              </span>
              <span>
                <i className="usage-secondary-swatch" />
                Выход
              </span>
            </>
          )}
          {hasGap && (
            <span>
              <i className="usage-pending-swatch" />
              Сумма ожидается
            </span>
          )}
        </figcaption>
      )}
      <div className="usage-grid">
        <div aria-hidden="true" className="usage-axis">
          {ticks.map((tickValue) => (
            <span key={tickValue}>{scaleLabel(tickValue)}</span>
          ))}
        </div>
        <div className="usage-plot">
          <svg
            aria-hidden="true"
            preserveAspectRatio="none"
            viewBox="0 0 100 100"
          >
            <defs>
              <linearGradient
                id={`${gradientId}-stroke`}
                gradientUnits="userSpaceOnUse"
                x1="0"
                x2="100"
                y1="0"
                y2="0"
              >
                <stop stopColor="#81d1ff" />
                <stop offset=".52" stopColor="#a6b6ff" />
                <stop offset="1" stopColor="#d7aeff" />
              </linearGradient>
              <linearGradient
                id={`${gradientId}-area`}
                gradientUnits="userSpaceOnUse"
                x1="0"
                x2="0"
                y1="2"
                y2="98"
              >
                <stop stopColor="#a5a8ff" stopOpacity=".55" />
                <stop offset=".56" stopColor="#8299ff" stopOpacity=".19" />
                <stop offset="1" stopColor="#6985ed" stopOpacity=".035" />
              </linearGradient>
              <linearGradient
                id={`${gradientId}-input`}
                x1="0"
                x2="0"
                y1="0"
                y2="1"
              >
                <stop stopColor="#9fcfff" />
                <stop offset="1" stopColor="#647bd7" />
              </linearGradient>
              <linearGradient
                id={`${gradientId}-output`}
                x1="0"
                x2="0"
                y1="0"
                y2="1"
              >
                <stop stopColor="#eedfff" />
                <stop offset="1" stopColor="#b79aed" />
              </linearGradient>
            </defs>
            {ticks.map((tickValue) => (
              <line
                className="usage-guide"
                key={tickValue}
                x1={0}
                x2={100}
                y1={y(tickValue)}
                y2={y(tickValue)}
                vectorEffect="non-scaling-stroke"
              />
            ))}
            {max === 0 && !hasGap && (
              <line
                className="usage-zero"
                stroke={paint("stroke")}
                x1="0"
                x2="100"
                y1="98"
                y2="98"
                vectorEffect="non-scaling-stroke"
              />
            )}
            {segments.map((segment) => {
              const [first] = segment;
              const end = segment.at(-1) ?? first;
              const points = segment
                .map((i) => `${x(i)},${y(data[i][0])}`)
                .join(" ");
              return (
                <g key={days[first].date}>
                  <polygon
                    className="usage-area"
                    fill={paint("area")}
                    points={`${x(first)},98 ${points} ${x(end)},98`}
                  />
                  {first === end ? (
                    <line
                      className="usage-line"
                      stroke={paint("stroke")}
                      x1={x(first)}
                      x2={x(first)}
                      y1={y(data[first][0])}
                      y2={y(data[first][0])}
                      vectorEffect="non-scaling-stroke"
                    />
                  ) : (
                    <polyline
                      className="usage-line"
                      stroke={paint("stroke")}
                      points={points}
                      vectorEffect="non-scaling-stroke"
                    />
                  )}
                </g>
              );
            })}
            {(metric === "tokens" || hasGap) &&
              data.map(([input, output], i) => {
                if (awaiting(i)) {
                  return (
                    <line
                      className="usage-pending"
                      key={days[i].date}
                      x1={x(i)}
                      x2={x(i)}
                      y1="2"
                      y2="98"
                      vectorEffect="non-scaling-stroke"
                    />
                  );
                }
                if (max === 0 && hasGap) {
                  return (
                    <line
                      className="usage-zero"
                      key={days[i].date}
                      stroke={paint("stroke")}
                      x1={step * i}
                      x2={step * (i + 1)}
                      y1="98"
                      y2="98"
                      vectorEffect="non-scaling-stroke"
                    />
                  );
                }
                if (metric !== "tokens" || input + output === 0) {
                  return null;
                }
                return (
                  <g key={days[i].date}>
                    <rect
                      fill={paint("input")}
                      height={98 - y(input)}
                      width={step * 0.58}
                      x={x(i) - step * 0.29}
                      y={y(input)}
                    />
                    {output > 0 && (
                      <rect
                        fill={paint("output")}
                        height={98 - y(output)}
                        width={step * 0.58}
                        x={x(i) - step * 0.29}
                        y={y(input + output)}
                      />
                    )}
                  </g>
                );
              })}
            {selected !== null && (
              <line
                className="usage-cursor"
                x1={x(index)}
                x2={x(index)}
                y1={2}
                y2={98}
                vectorEffect="non-scaling-stroke"
              />
            )}
          </svg>
          <input
            aria-label={`${metrics[metric]} по дням`}
            aria-valuetext={`${date} · ${detail}`}
            className="usage-scrubber"
            max={last}
            min={0}
            onBlur={() => setSelected(null)}
            onChange={(event) => setSelected(event.currentTarget.valueAsNumber)}
            onFocus={() => setSelected(index)}
            onPointerLeave={(event) => {
              if (document.activeElement !== event.currentTarget) {
                setSelected(null);
              }
            }}
            onPointerMove={(event) => {
              const bounds = event.currentTarget.getBoundingClientRect();
              setSelected(
                Math.max(
                  0,
                  Math.min(
                    last,
                    Math.floor(
                      ((event.clientX - bounds.left) * days.length) /
                        bounds.width
                    )
                  )
                )
              );
            }}
            type="range"
            value={index}
          />
          {selected !== null && (
            <>
              {!pending && (
                <span aria-hidden="true" className="usage-dot" style={anchor} />
              )}
              <span
                aria-hidden="true"
                className="usage-point"
                data-side={pointX > 50 ? "before" : "after"}
                data-vertical={pointY > 50 ? "above" : "below"}
                style={anchor}
              >
                <span>{date}</span>
                <strong>{detail}</strong>
              </span>
            </>
          )}
        </div>
        <div aria-hidden="true" className="usage-ticks">
          {tickIndices.map((i) => (
            <span key={days[i].date}>{dayLabel(days[i].date)}</span>
          ))}
        </div>
      </div>
      <span className="sr-only">
        Вертикальная ось — {unit}. Горизонтальная ось — дни в UTC.
      </span>
    </figure>
  );
};
