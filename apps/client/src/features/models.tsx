import { modelsQuery } from "@client/api";
import { CopyButton } from "@client/components/copy-button";
import { Icon } from "@client/components/icon";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { QueryState } from "@/components/feedback";
import { usd } from "@/lib/format";

export const Models = () => {
  const query = useQuery(modelsQuery);
  const [search, setSearch] = useState("");
  const needle = search.trim().toLowerCase();
  const matches = query.data?.filter(({ name, id }) =>
    `${name} ${id}`.toLowerCase().includes(needle)
  );
  return (
    <>
      <div className="toolbar">
        <p className="muted" style={{ margin: 0 }}>
          Передайте ID модели в поле <code className="mono">model</code>{" "}
          запроса.
        </p>
        <span className="spacer" />
        {!!query.data?.length && (
          <input
            aria-label="Поиск модели по имени или ID"
            className="select"
            onChange={(event) => setSearch(event.currentTarget.value)}
            placeholder="Поиск по имени или ID"
            type="search"
            value={search}
          />
        )}
      </div>
      <QueryState query={query} />
      {!!matches?.length && (
        <section
          aria-label="Доступные модели и цены"
          className="table-wrap"
          // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- Keyboard scrolling across the table.
        >
          <table className="t">
            <thead>
              <tr>
                <th scope="col">Модель</th>
                <th scope="col">ID для API</th>
                <th scope="col" style={{ textAlign: "right" }}>
                  Цена за 1 млн токенов, USD
                </th>
              </tr>
            </thead>
            <tbody>
              {matches.map((model) => (
                <tr key={model.id}>
                  <td>
                    <b>{model.name}</b>
                  </td>
                  <td>
                    <div className="model-id">
                      <code className="mono">{model.id}</code>
                      <CopyButton
                        iconOnly
                        label={`Скопировать ID ${model.id}`}
                        value={model.id}
                      />
                    </div>
                  </td>
                  <td className="num">{usd(model.pricePerMillionTokensUsd)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
      {query.data?.length === 0 && (
        <div className="empty">
          <Icon name="models" size={32} />
          <b>Каталог пока пуст</b>
          <span className="muted" style={{ fontSize: 14 }}>
            Здесь появятся опубликованные модели и их тарифы.
          </span>
        </div>
      )}
      {!!query.data?.length && matches?.length === 0 && (
        <output className="empty">Моделей с таким именем или ID нет.</output>
      )}
      {matches?.some((model) => model.pricePerMillionTokensUsd === null) && (
        <p className="muted" style={{ fontSize: 14, margin: 0 }}>
          Для моделей без фиксированной ставки стоимость каждого запроса
          доступна <a href="#usage">в истории</a>.
        </p>
      )}
    </>
  );
};
