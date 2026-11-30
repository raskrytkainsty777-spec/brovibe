import { useQueryClient } from "@tanstack/react-query";
import { Check, CircleAlert, Save } from "lucide-react";
import type { FormEvent, Ref } from "react";

import { api, modelsQuery } from "@/api";
import type { Model } from "@/api";
import { Status } from "@/components/feedback";
import { Field, formData } from "@/components/forms";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useAction } from "@/lib/use-action";

export const Publication = ({
  model,
  available,
}: {
  model: Model;
  available: boolean | undefined;
}) => {
  if (!model.enabled || !model.approved) {
    return <span className="status-chip">Скрыта</span>;
  }
  return available === false ? (
    <span className="status-chip warning">Вне каталога</span>
  ) : (
    <span className="status-chip positive">Опубликована</span>
  );
};

export const ModelPublication = ({
  model,
  available,
  headingRef,
}: {
  model: Model;
  available: boolean | undefined;
  headingRef: Ref<HTMLHeadingElement>;
}) => {
  const queryClient = useQueryClient();
  const publication = useAction();

  const saveModel = (event: FormEvent<HTMLFormElement>) => {
    const data = formData(event);
    void publication.run(async () => {
      await api(`/models/${model.id}`, "PUT", {
        approved: data.has("approved"),
        enabled: data.has("enabled"),
        name: data.get("name"),
      });
      await queryClient.invalidateQueries({ queryKey: modelsQuery.queryKey });
    }, "Настройки модели сохранены.");
  };

  return (
    <Card className="panel models-panel">
      <header className="models-editor-heading">
        <div>
          <h2 ref={headingRef} tabIndex={-1}>
            {model.name}
          </h2>
          <code className="models-code">{model.externalId}</code>
        </div>
        <Publication model={model} available={available} />
      </header>
      {available === false && (
        <p className="models-note">
          <CircleAlert aria-hidden="true" />
          Модели нет в каталоге активного закупочного ключа.
        </p>
      )}
      <form className="form-stack models-publication" onSubmit={saveModel}>
        <Field
          label="Отображаемое имя"
          name="name"
          defaultValue={model.name}
          maxLength={160}
          required
        />
        <fieldset className="models-publish-options">
          <legend>Публикация</legend>
          {(
            [
              ["approved", "Одобрена оператором"],
              ["enabled", "Доступна клиентам"],
            ] as const
          ).map(([name, label]) => (
            <label className="models-publish-option" key={name}>
              <span className="models-publish-check">
                <input
                  type="checkbox"
                  name={name}
                  defaultChecked={model[name]}
                />
                <Check aria-hidden="true" strokeWidth={2.5} />
              </span>
              {label}
            </label>
          ))}
        </fieldset>
        {!model.tariff && (
          <p className="hint">Для публикации сохраните первый тариф.</p>
        )}
        <div className="models-form-actions">
          <Button type="submit" disabled={publication.busy}>
            <Save aria-hidden="true" />
            {publication.busy ? "Сохранение…" : "Сохранить модель"}
          </Button>
          <Status message={publication.message} error={publication.error} />
        </div>
      </form>
    </Card>
  );
};
