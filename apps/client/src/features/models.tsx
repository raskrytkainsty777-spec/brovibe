import { modelsQuery } from "@client/api";
import { CopyButton } from "@client/components/copy-button";
import { useQuery } from "@tanstack/react-query";
import { Box, Search } from "lucide-react";
import { useState } from "react";

import { QueryState } from "@/components/feedback";
import { Input } from "@/components/ui/input";
import { usd } from "@/lib/format";

export const Models = () => {
  const query = useQuery(modelsQuery);
  const [search, setSearch] = useState("");
  const needle = search.trim().toLowerCase();
  const matches = query.data?.filter(({ name, id }) =>
    `${name} ${id}`.toLowerCase().includes(needle)
  );
  return (
    <section aria-label="Каталог моделей" className="detail-page">
      <div className="record-frame">
        <header className="record-toolbar">
          <div className="record-heading">
            <Box aria-hidden="true" />
            <div>
              <h2>Доступные модели</h2>
              <p>
                Передайте ID модели в поле <code>model</code> запроса.
              </p>
            </div>
          </div>
          {!!query.data?.length && (
            <label className="search-control catalog-search">
              <Search aria-hidden="true" size={16} />
              <Input
                aria-label="Поиск модели по имени или ID"
                type="search"
                placeholder="Поиск по имени или ID"
                value={search}
                onChange={(event) => setSearch(event.currentTarget.value)}
              />
            </label>
          )}
        </header>
        <table
          className="detail-grid model-table"
          aria-label="Доступные модели и цены"
        >
          <thead>
            <tr>
              <th scope="col">Модель</th>
              <th scope="col" className="catalog-id-col">
                ID для API
              </th>
              <th scope="col" className="catalog-price">
                Цена за 1 млн токенов
              </th>
            </tr>
          </thead>
          <tbody>
            {matches?.map((model) => {
              const identifier = (
                <div className="catalog-id">
                  <code>{model.id}</code>
                  <CopyButton
                    iconOnly
                    label={`Скопировать ID ${model.id}`}
                    value={model.id}
                  />
                </div>
              );
              return (
                <tr key={model.id}>
                  <td className="catalog-name">
                    <strong>{model.name}</strong>
                    <div className="catalog-mobile-id">{identifier}</div>
                  </td>
                  <td className="catalog-id-col">{identifier}</td>
                  <td className="catalog-price">
                    {model.pricePerMillionTokensUsd === null ? (
                      <>
                        <span aria-hidden="true">—</span>
                        <span className="sr-only">
                          Фиксированной ставки нет
                        </span>
                      </>
                    ) : (
                      usd(model.pricePerMillionTokensUsd)
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <QueryState query={query} />
        {!query.error && query.data?.length === 0 && (
          <div className="detail-empty">
            <Box aria-hidden="true" />
            <h2>Каталог пока пуст</h2>
            <p>Здесь появятся опубликованные модели и их тарифы.</p>
          </div>
        )}
        {!!query.data?.length && matches?.length === 0 && (
          <output className="detail-empty">
            Моделей с таким именем или ID нет.
          </output>
        )}
        {matches?.some((model) => model.pricePerMillionTokensUsd === null) && (
          <p className="catalog-note">
            Для моделей без фиксированной ставки стоимость каждого запроса
            доступна <a href="#requests">в истории</a>.
          </p>
        )}
      </div>
    </section>
  );
};
