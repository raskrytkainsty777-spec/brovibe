import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Box, ChevronRight, Plus } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import type { FormEvent } from "react";

import { api, modelsQuery, upstreamKeysQuery } from "@/api";
import type { Model, UpstreamKey } from "@/api";
import { QueryState, Status } from "@/components/feedback";
import { Field, formData, Select } from "@/components/forms";
import { closeModal, Modal } from "@/components/modal";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useAction } from "@/lib/use-action";

import { ModelPublication, Publication } from "./model-publication";
import { TariffEditor } from "./tariff-editor";

import "./models.css";

const AddModel = ({
  candidates,
  close,
  onAdd,
}: {
  candidates: string[];
  close: () => void;
  onAdd: (model: Model, dialog: HTMLDialogElement | null) => Promise<void>;
}) => {
  const action = useAction();

  const create = (event: FormEvent<HTMLFormElement>) => {
    const dialog = event.currentTarget.closest("dialog");
    const data = formData(event);
    void action.run(async () => {
      const model = await api<Model>("/models", "POST", {
        externalId: data.get("externalId"),
        name: data.get("name"),
      });
      await onAdd(model, dialog);
    });
  };

  return (
    <Modal title="Добавить модель" close={close} busy={action.busy}>
      <form className="form-stack" onSubmit={create}>
        <Select
          label="Внешний ID из закупочного каталога"
          name="externalId"
          required
          defaultValue=""
        >
          <option value="" disabled>
            Выберите модель
          </option>
          {candidates.map((externalId) => (
            <option key={externalId} value={externalId} dir="ltr">
              {externalId}
            </option>
          ))}
        </Select>
        <Field label="Отображаемое имя" name="name" maxLength={160} required />
        <Button type="submit" disabled={action.busy}>
          {action.busy ? "Добавление…" : "Добавить модель"}
        </Button>
        <Status error={action.error} />
      </form>
    </Modal>
  );
};

const CatalogAvailability = ({
  active,
  candidates,
}: {
  active: UpstreamKey | undefined;
  candidates: string[];
}) => {
  if (!active?.catalog.length) {
    return (
      <p className="hint">
        {active
          ? "Каталог активного ключа пуст. Проверьте подключение."
          : "Получите каталог, подключив закупочный ключ."}{" "}
        <a className="text-link" href="#upstream">
          Закупочные ключи
        </a>
      </p>
    );
  }
  return candidates.length === 0 ? (
    <p className="hint">Все модели закупочного каталога добавлены.</p>
  ) : null;
};

export const Models = () => {
  const query = useQuery(modelsQuery);
  const keys = useQuery(upstreamKeysQuery);
  const queryClient = useQueryClient();
  const heading = useRef<HTMLHeadingElement>(null);
  const [id, setId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [notice, setNotice] = useState("");
  const models = query.data ?? [];
  const active = keys.data?.find((key) => key.state === "active");
  const catalog = active?.catalog ?? [];
  const configuredModels = new Set(models.map((model) => model.externalId));
  const availableModels = new Set(catalog);
  const candidates = catalog.filter(
    (externalId) => !configuredModels.has(externalId)
  );
  const selected = models.find((model) => model.id === id) ?? models[0];

  useLayoutEffect(() => {
    if (id !== null) {
      heading.current?.focus();
    }
  }, [id]);

  const choose = (modelId: string) => {
    if (modelId === id) {
      heading.current?.focus();
    }
    setId(modelId);
  };

  const onAdd = async (model: Model, dialog: HTMLDialogElement | null) => {
    await queryClient.invalidateQueries({ queryKey: modelsQuery.queryKey });
    await closeModal(dialog);
    setAdding(false);
    setNotice("Модель добавлена.");
    choose(model.id);
  };

  return (
    <div className="models-view">
      <Card className="panel models-panel models-inventory">
        <header className="models-inventory-heading">
          <h2>Каталог моделей</h2>
          {query.data && candidates.length > 0 && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-haspopup="dialog"
              onClick={() => {
                setNotice("");
                setAdding(true);
              }}
            >
              <Plus aria-hidden="true" /> Добавить модель
            </Button>
          )}
        </header>
        <QueryState query={query} />
        {query.data && <QueryState query={keys} />}
        {query.data?.length === 0 && keys.data && (
          <p className="empty">
            Пока нет моделей.{" "}
            {candidates.length > 0 &&
              "Добавьте модель из закупочного каталога."}
          </p>
        )}
        {query.data && keys.data && (
          <CatalogAvailability active={active} candidates={candidates} />
        )}
        {models.length > 0 && (
          <ul className="models-list">
            {models.map((model) => (
              <li key={model.id}>
                <button
                  aria-controls="model-editor"
                  aria-pressed={selected?.id === model.id}
                  className="models-option"
                  onClick={() => choose(model.id)}
                  type="button"
                >
                  <span className="models-option-icon">
                    <Box aria-hidden="true" />
                  </span>
                  <span className="models-option-label">
                    <strong>{model.name}</strong>
                    <code className="models-code">{model.externalId}</code>
                    <Publication
                      model={model}
                      available={
                        keys.data && availableModels.has(model.externalId)
                      }
                    />
                  </span>
                  <ChevronRight aria-hidden="true" className="models-chevron" />
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="models-feedback">
          <Status message={notice} />
        </div>
      </Card>
      {selected && (
        <div className="models-detail" id="model-editor" key={selected.id}>
          <ModelPublication
            model={selected}
            headingRef={heading}
            available={keys.data && availableModels.has(selected.externalId)}
          />
          <TariffEditor model={selected} />
        </div>
      )}
      {adding && (
        <AddModel
          candidates={candidates}
          close={() => setAdding(false)}
          onAdd={onAdd}
        />
      )}
    </div>
  );
};
