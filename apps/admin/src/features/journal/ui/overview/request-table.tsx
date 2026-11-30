import { ArrowDown, ArrowRight } from "lucide-react";

import type { Operation } from "@/api";
import { Button } from "@/components/ui/button";
import { usd } from "@/lib/format";

import { accountingLabels, sourceLabels } from "../../model/labels";
import { DeliveryBadge } from "../delivery-badge";

const journalDate = new Intl.DateTimeFormat("ru-RU", {
  dateStyle: "medium",
  timeZone: "UTC",
});
const journalTime = new Intl.DateTimeFormat("ru-RU", {
  timeStyle: "medium",
  timeZone: "UTC",
});

export const RequestTable = ({
  items,
  open,
}: {
  items: Operation[];
  open: (id: string) => void;
}) => (
  <>
    <p className="journal-scroll-hint" id="journal-scroll-hint">
      <ArrowRight aria-hidden="true" />
      Прокрутите таблицу, чтобы увидеть суммы и открыть запрос.
    </p>
    <section
      className="table-wrap"
      aria-labelledby="journal-results-title"
      aria-describedby="journal-scroll-hint"
      // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- Keyboard users need to scroll this table horizontally.
      tabIndex={0}
    >
      <table>
        <thead>
          <tr>
            <th scope="col" aria-sort="descending">
              Время <ArrowDown aria-hidden="true" />
            </th>
            <th scope="col">Модель / ключ</th>
            <th scope="col">Статус</th>
            <th scope="col" className="journal-numeric">
              Закупка
            </th>
            <th scope="col" className="journal-numeric">
              Цена
            </th>
            <th scope="col" className="journal-numeric">
              Наценка
            </th>
            <th scope="col">Детали</th>
          </tr>
        </thead>
        <tbody>
          {items.map((operation) => {
            const date = new Date(operation.startedAt);
            return (
              <tr key={operation.id}>
                <td>
                  <time dateTime={operation.startedAt}>
                    <strong>{journalTime.format(date)}</strong>{" "}
                    <span className="subline">{journalDate.format(date)}</span>
                  </time>
                </td>
                <td>
                  <div className="journal-row-model">
                    <strong>{operation.modelName}</strong>
                    <span className="journal-mode">
                      {operation.mode.toUpperCase()}
                    </span>
                  </div>
                  <span className="subline">
                    {operation.clientOwnerLabel} · {operation.clientKeyName}
                  </span>
                </td>
                <td>
                  <DeliveryBadge status={operation.deliveryStatus} />
                  <span
                    className={`subline ${operation.accountingStatus === "needs_review" ? "journal-review-count" : ""}`}
                  >
                    {operation.accountingStatus === "known"
                      ? sourceLabels[operation.source]
                      : accountingLabels[operation.accountingStatus]}
                  </span>
                </td>
                <td className="amount journal-numeric">
                  {usd(operation.cost)}
                </td>
                <td className="amount journal-numeric">
                  {usd(operation.price)}
                </td>
                <td className="amount markup journal-numeric">
                  {usd(operation.markup)}
                </td>
                <td>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => open(operation.id)}
                  >
                    Открыть
                    <span className="sr-only"> запрос {operation.id}</span>
                  </Button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  </>
);
