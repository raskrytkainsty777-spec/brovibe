import { requestsQuery } from "@client/api";
import type { RequestRow } from "@client/api";
import { useInfiniteQuery } from "@tanstack/react-query";
import { ArrowDown, ArrowRight, List, RefreshCw, Search } from "lucide-react";
import { useState } from "react";

import { QueryState } from "@/components/feedback";
import { formData } from "@/components/forms";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { dateLabel, digits, usd } from "@/lib/format";

import "./requests.css";

const delivery = {
  in_progress: "Выполняется",
  completed: "Завершён",
  failed: "Ошибка",
  interrupted: "Прерван",
  cancelled: "Отменён",
};

const tokenCount = (value: number | null) =>
  value === null ? "—" : digits.format(value);

const HistoryRow = ({
  row,
  preview,
  chargesOnly,
}: {
  row: RequestRow;
  preview: boolean;
  chargesOnly: boolean;
}) => {
  const status = (
    <span className="history-status" data-state={row.deliveryStatus}>
      {delivery[row.deliveryStatus]}
    </span>
  );
  const time = <time dateTime={row.startedAt}>{dateLabel(row.startedAt)}</time>;
  const tokens = `${tokenCount(row.inputTokens)} / ${tokenCount(row.outputTokens)}`;
  return (
    <tr>
      <td className="history-identity">
        <strong>{row.model}</strong>
        <span>{row.keyName}</span>
        {!preview && <code>{row.id}</code>}
        <div className="history-mobile-details">
          {!chargesOnly && status}
          <span>{time} UTC</span>
          {!preview && !chargesOnly && (
            <span>Токены, вход / выход: {tokens}</span>
          )}
        </div>
      </td>
      <td className="history-detail-col">{time}</td>
      {!chargesOnly && <td className="history-detail-col">{status}</td>}
      {!preview && !chargesOnly && (
        <td className="history-detail-col">{tokens}</td>
      )}
      <td className="history-price">
        {row.priceUsd === null ? (
          <span>
            {row.deliveryStatus === "in_progress" ? "—" : "Ожидается сумма"}
          </span>
        ) : (
          usd(row.priceUsd)
        )}
      </td>
    </tr>
  );
};

const HistoryTable = ({
  rows,
  preview,
  chargesOnly,
}: {
  rows: RequestRow[] | undefined;
  preview: boolean;
  chargesOnly: boolean;
}) => {
  if (preview && !rows?.length) {
    return null;
  }
  return (
    <table
      className="history-grid"
      aria-label={
        chargesOnly ? "Списания за запросы" : "История обращений к моделям"
      }
    >
      <thead>
        <tr>
          <th scope="col">Модель и ключ</th>
          <th scope="col" className="history-detail-col" aria-sort="descending">
            Начало, UTC <ArrowDown aria-hidden="true" />
          </th>
          {!chargesOnly && (
            <th scope="col" className="history-detail-col">
              Статус
            </th>
          )}
          {!preview && !chargesOnly && (
            <th scope="col" className="history-detail-col">
              Токены, вход / выход
            </th>
          )}
          <th scope="col">{chargesOnly ? "Сумма, USD" : "Цена, USD"}</th>
        </tr>
      </thead>
      <tbody>
        {rows?.map((row) => (
          <HistoryRow
            key={row.id}
            row={row}
            preview={preview}
            chargesOnly={chargesOnly}
          />
        ))}
      </tbody>
    </table>
  );
};

const EmptyHistory = ({
  preview,
  chargesOnly,
  requestId,
}: {
  preview: boolean;
  chargesOnly: boolean;
  requestId: string;
}) => {
  if (preview || chargesOnly) {
    return (
      <p className="history-preview-empty">
        {chargesOnly ? "Списаний пока нет" : "Запросов пока нет."}
      </p>
    );
  }
  return (
    <div className="history-empty">
      <div className="history-motif" aria-hidden="true">
        {requestId ? <Search /> : <List />}
      </div>
      <h2>{requestId ? "Запрос не найден" : "Запросов пока нет"}</h2>
      <p>
        {requestId
          ? "Проверьте X-Request-Id в заголовке ответа."
          : "Отправьте первый запрос к модели, чтобы увидеть его стоимость и расход токенов."}
      </p>
      {!requestId && (
        <Button asChild className="history-connect">
          <a href="#connect">
            Подключить API <ArrowRight aria-hidden="true" />
          </a>
        </Button>
      )}
    </div>
  );
};

export const Requests = ({
  preview = false,
  chargesOnly = false,
}: {
  preview?: boolean;
  chargesOnly?: boolean;
}) => {
  const [requestId, setRequestId] = useState("");
  const query = useInfiniteQuery(requestsQuery(requestId, chargesOnly));
  const rows = preview
    ? query.data?.pages[0]?.items.slice(0, 4)
    : query.data?.pages.flatMap((page) => page.items);
  const fullHistory = !preview && !chargesOnly;
  const title = chargesOnly ? "Списания" : "Последние запросы";
  return (
    <section
      className="request-history"
      aria-label={fullHistory ? "Журнал запросов" : title}
    >
      {!fullHistory && (
        <header className="history-preview-heading">
          <h2>{title}</h2>
          <a className="history-link" href="#requests">
            {chargesOnly ? "Все запросы" : "Вся история"}{" "}
            <ArrowRight aria-hidden="true" />
          </a>
        </header>
      )}
      <div className="record-frame">
        {fullHistory && (
          <div className="history-tools">
            <div className="record-heading">
              <List aria-hidden="true" />
              <div>
                <h2>Журнал вызовов</h2>
                <p>Найдите запрос по ID из заголовка ответа.</p>
              </div>
            </div>
            <form
              className="history-search"
              aria-label="Поиск запроса"
              onSubmit={(event) => {
                const value = formData(event).get("requestId");
                setRequestId(typeof value === "string" ? value.trim() : "");
              }}
              onReset={() => setRequestId("")}
            >
              <label className="search-control history-input">
                <Search aria-hidden="true" />
                <span className="sr-only">Поиск по X-Request-Id</span>
                <Input
                  name="requestId"
                  type="text"
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="X-Request-Id"
                  pattern={String.raw`\s*[a-fA-F0-9]{8}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{12}\s*`}
                  title="Введите полный UUID из заголовка X-Request-Id."
                />
              </label>
              <Button type="submit" variant="outline">
                Найти
              </Button>
              {requestId && (
                <Button type="reset" variant="ghost">
                  Сбросить
                </Button>
              )}
            </form>
            <Button
              className="history-refresh"
              aria-label="Обновить историю"
              title="Обновить историю"
              disabled={query.isFetching}
              onClick={() => {
                void query.refetch();
              }}
              type="button"
              variant="ghost"
            >
              <RefreshCw aria-hidden="true" />
              <span>Обновить</span>
            </Button>
          </div>
        )}
        <HistoryTable rows={rows} preview={preview} chargesOnly={chargesOnly} />
        <QueryState query={query} />
        {!query.error && rows?.length === 0 && (
          <EmptyHistory
            preview={preview}
            requestId={requestId}
            chargesOnly={chargesOnly}
          />
        )}
      </div>
      {!preview && query.hasNextPage && (
        <div className="history-footer">
          <Button
            disabled={query.isFetching}
            onClick={() => {
              void query.fetchNextPage();
            }}
            type="button"
            variant="outline"
          >
            Загрузить ещё <ArrowDown aria-hidden="true" />
          </Button>
        </div>
      )}
    </section>
  );
};
