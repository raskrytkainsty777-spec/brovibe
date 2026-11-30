import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, History, RotateCw } from "lucide-react";
import { useState } from "react";

import { api, upstreamKeysQuery } from "@/api";
import type { Summary } from "@/api";
import { QueryState } from "@/components/feedback";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

import { journalRefreshMs, refreshJournal } from "../model/journal-data";
import type { JournalFilters, JournalPage } from "../model/journal-data";
import { OperationDetails } from "./details/operation-details";
import { FiltersForm } from "./overview/filters-form";
import { MoneySummary } from "./overview/money-summary";
import { RequestTable } from "./overview/request-table";

import "./journal.css";

export const Journal = () => {
  const upstream = useQuery(upstreamKeysQuery);
  const [filters, setFilters] = useState<JournalFilters>({});
  const [cursors, setCursors] = useState<(string | null)[]>([null]);
  const [openId, setOpenId] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const cursor = cursors.at(-1);
  const summary = useQuery({
    queryKey: ["summary", filters],
    refetchInterval: journalRefreshMs,
    staleTime: 0,
    queryFn: ({ signal }) =>
      api<Summary>(
        `/summary?${new URLSearchParams(filters)}`,
        "GET",
        undefined,
        signal
      ),
  });
  const requests = useQuery({
    queryKey: ["requests", filters, cursor],
    refetchInterval: journalRefreshMs,
    staleTime: 0,
    queryFn: ({ signal }) =>
      api<JournalPage>(
        `/requests?${new URLSearchParams({ ...filters, ...(cursor && { cursor }), limit: "25" })}`,
        "GET",
        undefined,
        signal
      ),
  });
  const nextCursor = requests.data?.nextCursor;
  const activeCount = Object.keys(filters).length;

  const refresh = () => {
    void refreshJournal(queryClient);
  };

  return (
    <div className="journal">
      <section aria-label="Сводка за период">
        <h2 className="sr-only">Сводка за период</h2>
        <QueryState query={summary} />
        {summary.data && <MoneySummary summary={summary.data} />}
      </section>
      <FiltersForm
        activeCount={activeCount}
        apply={(next) => {
          setFilters(next);
          setCursors([null]);
        }}
      />
      <Card className="journal-panel journal-results">
        <header className="journal-section-header">
          <div>
            <h2 id="journal-results-title">Запросы</h2>
            <p>Сначала новые. Время в UTC, суммы в USD.</p>
          </div>
          <Button
            variant="outline"
            disabled={requests.isFetching || summary.isFetching}
            onClick={refresh}
          >
            <RotateCw aria-hidden="true" /> Обновить
          </Button>
        </header>
        <QueryState query={requests} />
        {requests.data?.items.length === 0 && (
          <div className="journal-empty">
            <History aria-hidden="true" />
            <strong>
              {activeCount ? "Нет запросов по фильтрам" : "Запросов пока нет"}
            </strong>
            {activeCount ? (
              <Button form="journal-filters" type="reset" variant="outline">
                Сбросить фильтры
              </Button>
            ) : (
              upstream.data &&
              !upstream.data.some((key) => key.state === "active") && (
                <a className="text-link" href="#upstream">
                  Настроить закупочное подключение
                </a>
              )
            )}
          </div>
        )}
        {!!requests.data?.items.length && (
          <RequestTable items={requests.data.items} open={setOpenId} />
        )}
        {(cursors.length > 1 || nextCursor) && (
          <nav className="pagination" aria-label="Страницы журнала">
            <Button
              variant="outline"
              size="sm"
              disabled={cursors.length < 2}
              onClick={() => setCursors((pages) => pages.slice(0, -1))}
            >
              <ChevronLeft aria-hidden="true" /> Назад
            </Button>
            <span aria-live="polite">Страница {cursors.length}</span>
            <Button
              variant="outline"
              size="sm"
              disabled={!nextCursor}
              onClick={() => {
                if (nextCursor) {
                  setCursors((pages) => [...pages, nextCursor]);
                }
              }}
            >
              Далее <ChevronRight aria-hidden="true" />
            </Button>
          </nav>
        )}
      </Card>
      {openId && <OperationDetails id={openId} close={() => setOpenId(null)} />}
    </div>
  );
};
