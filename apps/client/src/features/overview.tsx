import { usageQuery } from "@client/api";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { QueryState } from "@/components/feedback";

import { OverviewResources } from "./overview-resources";
import { dayLabel, metrics, metricTotal, UsageChart } from "./usage-chart";
import type { Metric } from "./usage-chart";

import "./overview.css";

export const Overview = () => {
  const usage = useQuery(usageQuery);
  const [period, setPeriod] = useState(30);
  const [metric, setMetric] = useState<Metric>("requests");
  const days = usage.data?.daily.slice(-period) ?? [];
  const [start] = days;
  const end = days.at(-1);
  return (
    <>
      <section className="usage-panel" aria-labelledby="activity-title">
        <header className="usage-toolbar">
          <div>
            <h2 id="activity-title">Использование API</h2>
            {start && end && (
              <p className="usage-date-range">
                {dayLabel(start.date)} — {dayLabel(end.date)} · UTC
              </p>
            )}
          </div>
          <fieldset className="usage-period" aria-label="Период графика">
            {[7, 30].map((n) => (
              <button
                aria-pressed={period === n}
                key={n}
                onClick={() => setPeriod(n)}
                type="button"
              >
                {n} дней
              </button>
            ))}
          </fieldset>
        </header>
        <div className="usage-body">
          <fieldset className="usage-metrics" aria-label="Показатель графика">
            {Object.entries(metrics).map(([id, label]) => {
              const key = id as Metric;
              const value = days.length ? metricTotal(days, key) : "—";
              return (
                <button
                  aria-pressed={metric === key}
                  key={key}
                  onClick={() => setMetric(key)}
                  type="button"
                >
                  <span className="usage-label">{label}</span>
                  <strong
                    className="usage-value"
                    data-long={value.length > 11 || undefined}
                  >
                    {value}
                  </strong>
                </button>
              );
            })}
          </fieldset>
          {start && end && <UsageChart days={days} metric={metric} />}
        </div>
        <QueryState query={usage} />
        {!!days.length && !days.some((day) => day.requestCount > 0) && (
          <p className="usage-note">
            За этот период запросов нет.{" "}
            <a className="text-link" href="#connect">
              Как отправить запрос
            </a>
          </p>
        )}
        {!!usage.data?.unpricedCount && (
          <p className="usage-note">
            Запросов без итоговой цены: {usage.data.unpricedCount}. Баланс и
            расход обновятся автоматически.
          </p>
        )}
      </section>
      <OverviewResources />
    </>
  );
};
