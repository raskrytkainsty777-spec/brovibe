import { modelsQuery } from "@client/api";
import { CopyButton } from "@client/components/copy-button";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, Cable, Terminal } from "lucide-react";
import { useState } from "react";

import { QueryState } from "@/components/feedback";
import { Field, Select } from "@/components/forms";

const shellArgument = (value: string) => `'${value.replaceAll("'", "'\\''")}'`;

export const curlCommand = (base: string, key: string, model?: string) => {
  const url = `${base}/${model ? "chat/completions" : "models"}`;
  const lines = [
    `curl ${shellArgument(url)}`,
    `  -H ${shellArgument(`Authorization: Bearer ${key}`)}`,
  ];
  if (model) {
    const body = JSON.stringify(
      { model, messages: [{ role: "user", content: "Привет!" }] },
      null,
      2
    );
    lines.push(
      "  -H 'Content-Type: application/json'",
      `  --data ${shellArgument(body)}`
    );
  }
  return lines.join(" \\\n");
};

export const Connect = ({
  secret,
  onSecretChange,
}: {
  secret: string;
  onSecretChange: (value: string) => void;
}) => {
  const query = useQuery(modelsQuery);
  const [selected, setSelected] = useState("");
  const models = query.data ?? [];
  const model = models.find(({ id }) => id === selected) ?? models[0];
  const base = `${window.location.origin}/v1`;
  const key = secret.trim();
  const invalid = !!key && !/^[!-~]+$/u.test(key);
  const command = curlCommand(
    base,
    key && !invalid ? key : "<ВАШ_API_КЛЮЧ>",
    model?.id
  );
  return (
    <div className="detail-page">
      <div className="connect-docs">
        <section
          className="connect-settings record-frame"
          aria-label="Настройки подключения"
        >
          <header className="record-toolbar">
            <div className="record-heading">
              <Cable aria-hidden="true" />
              <div>
                <h2>Настройки клиента</h2>
                <p>Для OpenAI-совместимых приложений.</p>
              </div>
            </div>
          </header>
          <ol className="connect-steps">
            <li>
              <div>
                <h3>Базовый адрес API</h3>
                <div className="connect-address">
                  <code className="connect-url">{base}</code>
                  <CopyButton iconOnly label="Скопировать адрес" value={base} />
                </div>
              </div>
            </li>
            <li>
              <div>
                <Field
                  label="Секретный API-ключ"
                  autoComplete="off"
                  spellCheck={false}
                  type="password"
                  value={secret}
                  onChange={(event) =>
                    onSecretChange(event.currentTarget.value)
                  }
                  placeholder="brovibe_…"
                  aria-invalid={invalid || undefined}
                  aria-describedby="connect-key-hint"
                />
                <p id="connect-key-hint">
                  {invalid
                    ? "Вставьте ключ без пробелов и переносов строк."
                    : "При выходе из раздела поле очистится."}
                </p>
                <a className="detail-link" href="#keys">
                  Выпустить API-ключ{" "}
                  <ArrowUpRight aria-hidden="true" size={15} />
                </a>
              </div>
            </li>
            <li>
              <div>
                <QueryState query={query} />
                {!!models.length && (
                  <Select
                    label="Модель"
                    onChange={(event) => setSelected(event.currentTarget.value)}
                    value={model?.id}
                  >
                    {models.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name} · {item.id}
                      </option>
                    ))}
                  </Select>
                )}
                {query.data && models.length === 0 && (
                  <p>
                    Модели пока не опубликованы. Проверьте подключение запросом
                    к каталогу.
                  </p>
                )}
              </div>
            </li>
          </ol>
        </section>
        <section aria-label="Пример запроса curl" className="connect-example">
          <header>
            <span>
              <Terminal aria-hidden="true" size={17} /> Пример cURL
            </span>
            {key && !invalid && (
              <CopyButton label="Скопировать команду" value={command} />
            )}
          </header>
          <p className="connect-endpoint">
            <strong>{model ? "POST" : "GET"}</strong>
            <code>{model ? "/v1/chat/completions" : "/v1/models"}</code>
          </p>
          <pre>
            <code>
              <span className="connect-command">curl</span>
              {command.slice(4)}
            </code>
          </pre>
        </section>
      </div>
    </div>
  );
};
