import { requestsQuery, usageQuery } from "@client/api";
import type { RequestRow, UsageDay } from "@client/api";
import { Icon } from "@client/components/icon";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { Fragment, useState } from "react";

import { QueryState } from "@/components/feedback";
import { formData } from "@/components/forms";
import { dateLabel, digits, usd } from "@/lib/format";

import { metrics, metricTotal, modelSpend, UsageChart } from "./usage-chart";

const delivery = {
  in_progress: "Выполняется",
  completed: "Завершён",
  failed: "Ошибка",
  interrupted: "Прерван",
  cancelled: "Отменён",
};

const tokenCount = (value: number | null) =>
  value === null ? "—" : digits.format(value);

const price = (row: RequestRow) => {
  if (row.priceUsd !== null) {
    return usd(row.priceUsd);
  }
  return row.deliveryStatus === "in_progress" ? "—" : "Ожидается сумма";
};

const loadFile = (name: string, value: Blob) => {
  const href = URL.createObjectURL(value);
  const link = document.createElement("a");
  link.href = href;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(href), 0);
};

const csvCell = (data: string) => {
  // Quoting a spreadsheet cell does not prevent formula execution.
  const safe = /^[\s\uFEFF]*[=+\-@]/u.test(data) ? `'${data}` : data;
  return `"${safe.replaceAll('"', '""')}"`;
};

const exportRequests = (rows: RequestRow[]) => {
  const data = [
    [
      "ID",
      "Время UTC",
      "Модель",
      "Ключ",
      "Токены вход",
      "Токены выход",
      "Цена USD",
      "Статус",
    ],
    ...rows.map((row) => [
      row.id,
      row.startedAt,
      row.model,
      row.keyName,
      String(row.inputTokens ?? ""),
      String(row.outputTokens ?? ""),
      row.priceUsd ?? "",
      delivery[row.deliveryStatus],
    ]),
  ];
  loadFile(
    "brovibe-requests.csv",
    new Blob(
      [
        "\uFEFF",
        data.map((cells) => cells.map(csvCell).join(";")).join("\r\n"),
      ],
      {
        type: "text/csv;charset=utf-8",
      }
    )
  );
};

const RequestTable = ({
  rows,
  chargesOnly = false,
}: {
  rows: RequestRow[];
  chargesOnly?: boolean;
}) => {
  const [expanded, setExpanded] = useState<string | null>(null);
  return (
    <section
      aria-label={chargesOnly ? "Списания за запросы" : "Журнал запросов"}
      className="table-wrap"
      // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- Keyboard scrolling across the table.
    >
      <table className="t" style={{ minWidth: chargesOnly ? 680 : 880 }}>
        <thead>
          <tr>
            <th scope="col">{chargesOnly ? "Дата, UTC" : "Время, UTC"}</th>
            <th scope="col">{chargesOnly ? "Тип" : "Модель"}</th>
            <th scope="col">{chargesOnly ? "Модель и ключ" : "Ключ"}</th>
            {!chargesOnly && <th scope="col">Токены вх / вых</th>}
            <th scope="col" style={{ textAlign: "right" }}>
              {chargesOnly ? "Сумма, USD" : "Цена, USD"}
            </th>
            <th scope="col" style={{ textAlign: "right" }}>
              Статус
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const time = (
              <time dateTime={row.startedAt}>{dateLabel(row.startedAt)}</time>
            );
            if (chargesOnly) {
              return (
                <tr key={row.id}>
                  <td className="muted">{time}</td>
                  <td>Списание</td>
                  <td>
                    {row.model} · {row.keyName}
                  </td>
                  <td className="num">{price(row)}</td>
                  <td style={{ textAlign: "right" }}>
                    <span className="badge badge--ok">Подтверждено</span>
                  </td>
                </tr>
              );
            }
            const open = row.id === (expanded ?? rows[0]?.id);
            return (
              <Fragment key={row.id}>
                <tr
                  className="row-click"
                  onClick={() => setExpanded(open ? "" : row.id)}
                >
                  <td className="mono muted">
                    <button
                      aria-controls={open ? `request-${row.id}` : undefined}
                      aria-expanded={open}
                      className="journal-row-button"
                      type="button"
                    >
                      {time}
                      <span className="sr-only"> — сведения о запросе</span>
                    </button>
                  </td>
                  <td>{row.model}</td>
                  <td>{row.keyName}</td>
                  <td className="mono">
                    {tokenCount(row.inputTokens)} /{" "}
                    {tokenCount(row.outputTokens)}
                  </td>
                  <td className="num">{price(row)}</td>
                  <td style={{ textAlign: "right" }}>
                    {delivery[row.deliveryStatus]}
                  </td>
                </tr>
                {open && (
                  <tr className="calc" id={`request-${row.id}`}>
                    <td colSpan={6}>
                      X-Request-Id {row.id} ·{" "}
                      {row.priceUsd === null
                        ? price(row)
                        : `Подтверждённая цена ${price(row)}`}
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </section>
  );
};

const More = ({
  query,
}: {
  query: ReturnType<typeof useInfiniteQuery<unknown>>;
}) =>
  query.hasNextPage && (
    <button
      className="btn btn--outline"
      disabled={query.isFetching}
      onClick={() => {
        void query.fetchNextPage();
      }}
      style={{ alignSelf: "flex-start" }}
      type="button"
    >
      Загрузить ещё
    </button>
  );

const Charges = () => {
  const query = useInfiniteQuery(requestsQuery("", true));
  const rows = query.data?.pages.flatMap((page) => page.items) ?? [];
  return (
    <section aria-label="История операций">
      <h3 className="journal-heading">История операций</h3>
      <QueryState query={query} />
      {rows.length ? (
        <RequestTable chargesOnly rows={rows} />
      ) : (
        query.data && <p className="muted">Списаний пока нет</p>
      )}
      <More query={query} />
    </section>
  );
};

const TopModels = ({
  rows,
  partial,
}: {
  rows: RequestRow[];
  partial: boolean;
}) => {
  const models = modelSpend(rows).slice(0, 4);
  const max = models[0]?.[1];
  return (
    <section className="card usage-top-models">
      <h3>Топ моделей</h3>
      {partial && <p className="muted">По загруженным запросам</p>}
      {!models.length && (
        <p className="muted">Нет подтверждённых расходов за период.</p>
      )}
      {models.map(([model, spend]) => (
        <div className="top-model" key={model}>
          <div>
            <span>{model}</span>
            <b>{usd(spend.toFixed(spend.decimalPlaces()))}</b>
          </div>
          <span className="progress">
            <i
              style={{
                width: `${max?.isPositive() && !max.isZero() ? spend.div(max).times(100).toNumber() : 0}%`,
              }}
            />
          </span>
        </div>
      ))}
    </section>
  );
};

const periods = [
  { value: "1", label: "Сегодня" },
  { value: "7", label: "7 дней" },
  { value: "30", label: "30 дней" },
  { value: "custom", label: "Свой период" },
];

const RequestJournal = ({
  onSearch,
  query,
  requestId,
  result,
  rows,
}: {
  onSearch: (requestId: string) => void;
  query: ReturnType<typeof useInfiniteQuery<unknown>>;
  requestId: string;
  result: ReturnType<typeof useInfiniteQuery<unknown>>;
  rows: RequestRow[];
}) => (
  <section>
    <h3 className="journal-heading">Журнал запросов</h3>
    <form
      aria-label="Поиск запроса"
      className="toolbar journal-search"
      onReset={() => onSearch("")}
      onSubmit={(event) => {
        const value = formData(event).get("requestId");
        onSearch(typeof value === "string" ? value.trim() : "");
      }}
    >
      <input
        aria-label="Поиск по X-Request-Id"
        autoComplete="off"
        className="select"
        name="requestId"
        pattern={String.raw`\s*[a-fA-F0-9]{8}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{12}\s*`}
        placeholder="X-Request-Id"
        spellCheck={false}
        title="Введите полный UUID из заголовка X-Request-Id."
      />
      <button className="btn btn--outline btn--sm" type="submit">
        Найти
      </button>
      {requestId && (
        <button className="btn btn--link" type="reset">
          Сбросить
        </button>
      )}
    </form>
    <QueryState query={result} />
    {rows.length ? (
      <RequestTable rows={rows} />
    ) : (
      result.data && (
        <p className="muted">
          {requestId
            ? "Запрос не найден. Проверьте X-Request-Id в заголовке ответа."
            : "В загруженных запросах нет совпадений."}
        </p>
      )
    )}
    {!requestId && <More query={query} />}
  </section>
);

const ActiveUsage = ({ daily }: { daily: UsageDay[] }) => {
  const [period, setPeriod] = useState("30");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [key, setKey] = useState("");
  const [model, setModel] = useState("");
  const [requestId, setRequestId] = useState("");
  const query = useInfiniteQuery(requestsQuery());
  const found = useInfiniteQuery({
    ...requestsQuery(requestId),
    enabled: !!requestId,
  });
  const loaded = query.data?.pages.flatMap((page) => page.items) ?? [];
  const first = daily[0]?.date ?? "";
  const last = daily.at(-1)?.date ?? "";
  const days =
    period === "custom"
      ? daily.filter(
          (day) => day.date >= (start || first) && day.date <= (end || last)
        )
      : daily.slice(-Number(period));
  const dates = new Set(days.map((day) => day.date));
  const byDate = loaded.filter((row) => dates.has(row.startedAt.slice(0, 10)));
  const journal = requestId
    ? (found.data?.pages.flatMap((page) => page.items) ?? [])
    : byDate.filter(
        (row) =>
          (!key || row.keyName === key) && (!model || row.model === model)
      );
  const keys = [...new Set(loaded.map((row) => row.keyName))];
  const models = [...new Set(loaded.map((row) => row.model))];

  return (
    <>
      <div aria-label="Период статистики" className="toolbar">
        <div className="chips">
          {periods.map(({ value, label }) => (
            <button
              aria-pressed={period === value}
              className="chip"
              key={value}
              onClick={() => setPeriod(value)}
              type="button"
            >
              {label}
            </button>
          ))}
        </div>
        <span className="spacer" />
        <select
          aria-label="Ключ в журнале"
          className="select"
          disabled={!!requestId}
          onChange={(event) => setKey(event.currentTarget.value)}
          value={key}
        >
          <option value="">Все ключи</option>
          {keys.map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
        <select
          aria-label="Модель в журнале"
          className="select"
          disabled={!!requestId}
          onChange={(event) => setModel(event.currentTarget.value)}
          value={model}
        >
          <option value="">Все модели</option>
          {models.map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
        <button
          className="btn btn--outline btn--sm"
          disabled={!journal.length}
          onClick={() => exportRequests(journal)}
          title="Выгрузить загруженные запросы"
          type="button"
        >
          Выгрузить CSV
        </button>
      </div>
      {period === "custom" && (
        <div className="toolbar">
          <label>
            С{" "}
            <input
              className="select"
              max={end || last}
              min={first}
              onChange={(event) => setStart(event.currentTarget.value)}
              type="date"
              value={start || first}
            />
          </label>
          <label>
            По{" "}
            <input
              className="select"
              max={last}
              min={start || first}
              onChange={(event) => setEnd(event.currentTarget.value)}
              type="date"
              value={end || last}
            />
          </label>
          <span className="muted">UTC</span>
        </div>
      )}
      <div className="stats">
        {(Object.keys(metrics) as (keyof typeof metrics)[]).map((metric) => (
          <div className="stat" key={metric}>
            <div>{metrics[metric]}</div>
            <div>{metricTotal(days, metric)}</div>
          </div>
        ))}
        <div
          className="stat"
          title="API пока не сообщает объём токенов из кеша."
        >
          <div>Из кеша</div>
          <div>
            <span aria-hidden="true">—</span>
            <span className="sr-only">Данные пока недоступны</span>
          </div>
        </div>
        <div
          className="stat stat--hi"
          title="API пока не сообщает сопоставимые цены провайдеров."
        >
          <div>Выгода против официальной цены</div>
          <div>
            <span aria-hidden="true">—</span>
            <span className="sr-only">Данные пока недоступны</span>
          </div>
        </div>
      </div>
      <div className="usage-panels">
        <section className="card usage-chart-card">
          <UsageChart days={days} />
        </section>
        <TopModels partial={query.hasNextPage} rows={byDate} />
      </div>
      <RequestJournal
        onSearch={setRequestId}
        query={query}
        requestId={requestId}
        result={requestId ? found : query}
        rows={journal}
      />
    </>
  );
};

const Usage = () => {
  const usage = useQuery(usageQuery);
  if (!usage.data) {
    return <QueryState query={usage} />;
  }
  if (!usage.data.requestCount) {
    return (
      <div className="empty">
        <Icon name="usage" size={32} strokeWidth={1.6} />
        <b>Статистика появится после первого запроса</b>
        <span className="muted" style={{ fontSize: 14 }}>
          Подключите инструмент — расход и модели будут видны здесь.
        </span>
        <a
          className="btn btn--primary"
          href="#connect"
          style={{ marginTop: 6 }}
        >
          Подключить
        </a>
      </div>
    );
  }

  return (
    <>
      <QueryState query={usage} />
      <ActiveUsage daily={usage.data.daily} />
    </>
  );
};

export const Requests = ({ chargesOnly = false }: { chargesOnly?: boolean }) =>
  chargesOnly ? <Charges /> : <Usage />;
