import { useQuery } from "@tanstack/react-query";
import { useRef, useState } from "react";
import type { ReactNode } from "react";

import { api } from "@/api";
import type { Operation } from "@/api";
import { QueryState } from "@/components/feedback";
import { Modal } from "@/components/modal";
import { dateLabel, decimal, digits, usd } from "@/lib/format";

import { journalRefreshMs } from "../../model/journal-data";
import {
  accountingLabels,
  moneyFields,
  moneyLabels,
  sourceLabels,
} from "../../model/labels";
import { DeliveryBadge } from "../delivery-badge";
import { ResolveForm } from "./resolve-form";

const RecordFields = ({ rows }: { rows: [string, ReactNode][] }) => (
  <dl className="record-fields">
    {rows.map(([label, value]) => (
      <div key={label}>
        <dt>{label}</dt>
        <dd>{value ?? "—"}</dd>
      </div>
    ))}
  </dl>
);

export const OperationDetails = ({
  id,
  close,
}: {
  id: string;
  close: () => void;
}) => {
  const [resolved, setResolved] = useState(false);
  const resolutionStatus = useRef<HTMLOutputElement>(null);
  const query = useQuery<Operation>({
    queryKey: ["operation", id],
    refetchInterval: ({ state }) =>
      state.data?.source === "unknown" ? journalRefreshMs : false,
    queryFn: ({ signal }) =>
      api<Operation>(`/requests/${id}`, "GET", undefined, signal),
  });
  const operation = query.data;

  return (
    <Modal title="Карточка запроса" close={close}>
      <output
        className="journal-detail-status"
        ref={resolutionStatus}
        tabIndex={-1}
      >
        {resolved && "Сверка сохранена"}
      </output>
      <QueryState query={query} />
      {operation && (
        <>
          <div className="journal-detail-meta">
            <div>
              <strong>{operation.modelName}</strong>
              <code>{operation.externalModelId}</code>
            </div>
            <div className="journal-detail-badges">
              <span className="journal-mode">
                {operation.mode.toUpperCase()}
              </span>
              <DeliveryBadge status={operation.deliveryStatus} />
              <span
                className={`status-chip ${operation.accountingStatus === "needs_review" ? "warning" : ""}`}
              >
                {accountingLabels[operation.accountingStatus]}
              </span>
            </div>
          </div>
          <section className="detail-group">
            <h3>Расчёт</h3>
            <div className="detail-money">
              {moneyFields.map((field) => (
                <div key={field}>
                  <span>{moneyLabels[field]}, USD</span>
                  <strong>{usd(operation[field])}</strong>
                </div>
              ))}
            </div>
            <p className="journal-source-label">
              Источник <strong>{sourceLabels[operation.source]}</strong>
            </p>
          </section>
          <section className="detail-group">
            <h3>Запрос и доставка</h3>
            <RecordFields
              rows={[
                ["Локальный ID", operation.id],
                ["Внешний ID", operation.upstreamRequestId],
                ["Начало, UTC", dateLabel(operation.startedAt)],
                ["Окончание, UTC", dateLabel(operation.finishedAt)],
                [
                  "Длительность",
                  operation.durationMs === null
                    ? null
                    : `${digits.format(operation.durationMs)} мс`,
                ],
                [
                  "Клиентский ключ",
                  `${operation.clientOwnerLabel} · ${operation.clientKeyName} · ${operation.clientKeyPrefix}…`,
                ],
                [
                  "Закупочный ключ",
                  `${operation.upstreamKeyName} · ${operation.upstreamKeyMask}`,
                ],
                ["HTTP шлюза", operation.clientStatus],
                ["HTTP поставщика", operation.upstreamStatus],
                ["Код сбоя", operation.failureReason],
                [
                  "Входные токены",
                  operation.inputTokens === null
                    ? null
                    : digits.format(operation.inputTokens),
                ],
                [
                  "Выходные токены",
                  operation.outputTokens === null
                    ? null
                    : digits.format(operation.outputTokens),
                ],
                [
                  "Взвешенные единицы",
                  operation.weightedUnits === null
                    ? null
                    : decimal(operation.weightedUnits),
                ],
              ]}
            />
          </section>
          <section className="detail-group">
            <h3>Тариф</h3>
            <RecordFields
              rows={[
                ["Версия тарифа", `№${operation.tariffVersion}`],
                ["Ставка за 1 млн ед.", usd(operation.rate)],
                ["Вес модели", decimal(operation.weight)],
                ["Наценка в тарифе", `${operation.markupBps / 100}%`],
                ["Основание тарифа", operation.tariffEvidence],
              ]}
            />
          </section>
          {operation.resolvedAt && (
            <section className="detail-group">
              <h3>Ручная сверка</h3>
              <RecordFields
                rows={[
                  ["Подтвердил", operation.resolvedBy],
                  ["Время, UTC", dateLabel(operation.resolvedAt)],
                  ["Основание", operation.resolutionEvidence],
                  ["Номер записи или ссылка", operation.resolutionReference],
                  ["Прежняя оценка", usd(operation.previousCost)],
                ]}
              />
            </section>
          )}
          {operation.accountingStatus !== "pending" &&
            (operation.source === "unknown" ||
              operation.source === "calculated") && (
              <ResolveForm
                key={operation.version}
                operation={operation}
                onResolved={() => {
                  setResolved(true);
                  requestAnimationFrame(() =>
                    resolutionStatus.current?.focus()
                  );
                }}
              />
            )}
        </>
      )}
    </Modal>
  );
};
