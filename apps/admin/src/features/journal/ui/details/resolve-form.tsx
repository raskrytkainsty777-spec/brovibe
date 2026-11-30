import { useQueryClient } from "@tanstack/react-query";
import type { FormEvent } from "react";

import { api } from "@/api";
import type { Operation } from "@/api";
import { Status } from "@/components/feedback";
import { Field, formData } from "@/components/forms";
import { Button } from "@/components/ui/button";
import { useAction } from "@/lib/use-action";

import { refreshJournal } from "../../model/journal-data";

export const ResolveForm = ({
  operation,
  onResolved,
}: {
  operation: Operation;
  onResolved: () => void;
}) => {
  const action = useAction();
  const queryClient = useQueryClient();
  const resolve = (event: FormEvent<HTMLFormElement>) => {
    const data = formData(event);
    void action.run(async () => {
      await api(`/requests/${operation.id}/resolve`, "POST", {
        version: operation.version,
        cost: String(data.get("cost")).replace(",", "."),
        evidence: data.get("evidence"),
        reference: data.get("reference"),
      });
      onResolved();
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["operation", operation.id],
        }),
        refreshJournal(queryClient),
      ]);
    }, "Сверка сохранена");
  };
  return (
    <section className="journal-reconciliation">
      <h3>Ручная сверка</h3>
      <p className="hint">
        Укажите закупку из записи поставщика. Если расход подтверждённо нулевой,
        введите 0.
      </p>
      <form className="form-stack" onSubmit={resolve}>
        <div className="form-grid">
          <Field
            label="Окончательная закупка, USD"
            name="cost"
            inputMode="decimal"
            pattern={String.raw`\d+(?:[.,]\d{1,12})?`}
            required
          />
          <Field label="Номер записи или ссылка" name="reference" required />
        </div>
        <label className="field">
          Основание <textarea name="evidence" required rows={3} />
        </label>
        <Button type="submit" disabled={action.busy}>
          Подтвердить сверку
        </Button>
      </form>
      <Status message={action.message} error={action.error} />
      {action.error && (
        <Button
          variant="outline"
          onClick={() => {
            void queryClient.invalidateQueries({
              queryKey: ["operation", operation.id],
            });
          }}
        >
          Обновить запись
        </Button>
      )}
    </section>
  );
};
