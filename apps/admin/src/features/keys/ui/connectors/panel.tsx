import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, RadioTower } from "lucide-react";
import { useState } from "react";

import { connectorsQuery } from "@/api";
import { QueryState } from "@/components/feedback";
import { Button } from "@/components/ui/button";

import { accountingModeLabels, ConnectorEditor } from "./editor";

import "./connectors.css";

export const ConnectorPanel = () => {
  const query = useQuery(connectorsQuery);
  const cache = useQueryClient();
  const [editor, setEditor] = useState<{ profileId?: string } | null>(null);
  const profile = query.data?.items.find(({ id }) => id === editor?.profileId);

  return (
    <section
      aria-labelledby="connector-heading"
      className="keys-panel keys-compose"
    >
      <header className="keys-panel-title connector-heading">
        <span aria-hidden="true" className="keys-icon keys-icon-accent">
          <RadioTower />
        </span>
        <h2 id="connector-heading">Подключения к площадкам</h2>
        <Button
          disabled={!query.data}
          size="sm"
          onClick={() => setEditor({})}
          type="button"
        >
          <Plus aria-hidden="true" /> Добавить подключение
        </Button>
      </header>
      <QueryState query={query} />
      {query.data?.items.length === 0 && (
        <p className="keys-caption">
          Добавьте площадку, чтобы привязать к ней закупочный ключ.
        </p>
      )}
      {!!query.data?.items.length && (
        <ul className="connector-list">
          {query.data.items.map((item) => (
            <li key={item.id}>
              <div>
                <strong>{item.name}</strong>
                <p className="keys-caption">
                  {query.data?.kinds.find(({ id }) => id === item.kind)?.label}{" "}
                  · {accountingModeLabels[item.accountingMode]}
                </p>
                <code>{item.baseUrl}</code>
              </div>
              <Button
                size="sm"
                variant="outline"
                type="button"
                onClick={() => setEditor({ profileId: item.id })}
              >
                Настроить <span className="sr-only">{item.name}</span>
              </Button>
            </li>
          ))}
        </ul>
      )}
      {editor && query.data && (
        <ConnectorEditor
          close={() => setEditor(null)}
          kinds={query.data.kinds}
          profile={profile}
          saved={() =>
            cache.invalidateQueries({ queryKey: connectorsQuery.queryKey })
          }
        />
      )}
    </section>
  );
};
