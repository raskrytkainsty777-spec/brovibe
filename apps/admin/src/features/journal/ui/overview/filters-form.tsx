import { useQuery } from "@tanstack/react-query";
import { ListFilter } from "lucide-react";
import { useRef, useState } from "react";
import type { FormEvent } from "react";

import { clientKeysQuery, modelsQuery } from "@/api";
import { Field, formData, Select } from "@/components/forms";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

import type { JournalFilters } from "../../model/journal-data";
import {
  accountingLabels,
  sourceLabels,
  deliveryLabels,
} from "../../model/labels";

export const FiltersForm = ({
  activeCount,
  apply,
}: {
  activeCount: number;
  apply: (filters: JournalFilters) => void;
}) => {
  const keys = useQuery(clientKeysQuery);
  const models = useQuery(modelsQuery);
  const [error, setError] = useState("");
  const endField = useRef<HTMLInputElement>(null);
  const submit = (event: FormEvent<HTMLFormElement>) => {
    const data = formData(event);
    const from = data.get("from");
    const to = data.get("to");
    if (
      typeof from === "string" &&
      from &&
      typeof to === "string" &&
      to &&
      from >= to
    ) {
      setError("Укажите конец периода позже начала.");
      endField.current?.focus();
      return;
    }
    setError("");
    const filters: JournalFilters = {};
    for (const [name, value] of data) {
      if (typeof value === "string" && value) {
        // The controls show UTC, but datetime-local has no timezone of its own.
        filters[name] =
          name === "from" || name === "to"
            ? new Date(`${value}Z`).toISOString()
            : value;
      }
    }
    apply(filters);
  };
  return (
    <Card className="journal-panel journal-filter-panel">
      <header className="journal-section-header">
        <div>
          <h2>Фильтры</h2>
          <p>Период в UTC. Начало включено, конец исключён.</p>
        </div>
        {activeCount > 0 && (
          <span className="journal-filter-count">Применено {activeCount}</span>
        )}
      </header>
      <form
        className="journal-filter-form"
        id="journal-filters"
        onSubmit={submit}
        onReset={() => {
          setError("");
          apply({});
        }}
      >
        <div className="journal-filter-grid">
          <Field
            label="Начало, UTC"
            name="from"
            type="datetime-local"
            min="0001-01-01T00:00"
            max="9999-12-31T23:59"
          />
          <Field
            ref={endField}
            label="Конец, UTC"
            name="to"
            type="datetime-local"
            min="0001-01-01T00:00"
            max="9999-12-31T23:59"
            aria-invalid={!!error}
            aria-describedby={error ? "period-error" : undefined}
          />
          <Select label="Модель" name="modelId">
            <option value="">Все модели</option>
            {models.data?.map((model) => (
              <option key={model.id} value={model.id}>
                {model.name} · {model.externalId}
              </option>
            ))}
          </Select>
          <Select label="Клиентский ключ" name="clientKeyId">
            <option value="">Все ключи</option>
            {keys.data?.map((key) => (
              <option key={key.id} value={key.id}>
                {key.ownerLabel} · {key.name} · {key.prefix}…
              </option>
            ))}
          </Select>
          <Select label="Доставка" name="deliveryStatus">
            <option value="">Любой статус</option>
            {Object.entries(deliveryLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
          <Select label="Расчёт" name="accountingStatus">
            <option value="">Любой статус</option>
            {Object.entries(accountingLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
          <Select label="Источник суммы" name="source">
            <option value="">Все источники</option>
            {Object.entries(sourceLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </div>
        {error && (
          <p role="alert" className="error" id="period-error">
            {error}
          </p>
        )}
        <div className="row-actions journal-filter-actions">
          <Button type="submit">
            <ListFilter aria-hidden="true" /> Применить
          </Button>
          <Button type="reset" variant="outline">
            Сбросить
          </Button>
        </div>
      </form>
    </Card>
  );
};
