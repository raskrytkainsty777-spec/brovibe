import { modelsQuery } from "@client/api";
import { CopyButton } from "@client/components/copy-button";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react";

import { QueryState } from "@/components/feedback";

import { Requests } from "./requests";

import "./overview-resources.css";

export const OverviewResources = () => {
  const models = useQuery(modelsQuery);
  return (
    <div className="overview-resources">
      <Requests preview />
      <section aria-labelledby="overview-models">
        <header className="history-preview-heading">
          <h2 id="overview-models">Модели</h2>
          <a className="history-link" href="#models">
            Каталог <ArrowRight aria-hidden="true" />
          </a>
        </header>
        <div className="record-frame">
          <QueryState query={models} />
          {models.data && (
            <ul className="overview-model-list">
              {models.data.slice(0, 3).map((model) => (
                <li key={model.id}>
                  <div>
                    <strong>{model.name}</strong>
                    <code>{model.id}</code>
                  </div>
                  <CopyButton
                    iconOnly
                    label={`Скопировать ID ${model.id}`}
                    value={model.id}
                  />
                </li>
              ))}
            </ul>
          )}
          {models.data?.length === 0 && (
            <p className="history-preview-empty">
              Опубликованных моделей пока нет.
            </p>
          )}
        </div>
      </section>
    </div>
  );
};
