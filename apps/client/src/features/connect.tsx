import { modelsQuery } from "@client/api";
import { CopyButton } from "@client/components/copy-button";
import { Icon } from "@client/components/icon";
import { useQuery } from "@tanstack/react-query";
import { Tabs } from "radix-ui";
import { useState } from "react";

import { QueryState } from "@/components/feedback";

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

const tools = [
  {
    name: "Claude Code",
    kind: "терминал",
    guide:
      "Для прямого подключения Claude Code нужен API Anthropic Messages. BroVibe сейчас поддерживает OpenAI Chat Completions.",
    docs: "https://code.claude.com/docs/en/llm-gateway-protocol",
    unavailable: true,
  },
  {
    name: "Codex",
    kind: "терминал",
    guide:
      "Для прямого подключения Codex нужен Responses API. BroVibe сейчас поддерживает OpenAI Chat Completions.",
    docs: "https://learn.chatgpt.com/docs/config-file/config-reference#model-providers-id-wire-api",
    unavailable: true,
  },
  {
    name: "Cursor",
    kind: "редактор",
    guide:
      "Откройте Cursor Settings → Models. Если ваша версия поддерживает переопределение OpenAI Base URL и Chat Completions, укажите адрес BroVibe, добавьте ключ и модель.",
    docs: "https://prod.cursor.com/help/models-and-usage/api-keys",
  },
  {
    name: "Cline",
    kind: "редактор",
    guide:
      "В настройках API Provider выберите OpenAI Compatible. Заполните Base URL, API Key и Model ID.",
    docs: "https://docs.cline.bot/provider-config/openai-compatible",
  },
  {
    name: "OpenCode",
    kind: "терминал",
    guide:
      "В opencode.json добавьте провайдера BroVibe с пакетом @opencode/ai/providers/openai-compatible, адресом Base URL и моделью. Передайте ключ через переменную BROVIBE_API_KEY.",
    docs: "https://opencode.ai/docs/providers/#custom",
  },
  {
    name: "Hermes",
    kind: "агент",
    guide:
      "Запустите hermes model и выберите Custom Endpoint. Введите Base URL, ключ и ID модели BroVibe.",
    docs: "https://hermes-agent.nousresearch.com/docs/integrations/providers",
  },
  {
    name: "n8n",
    kind: "автоматизация",
    guide:
      "В узле HTTP Request выберите POST на адрес Base URL + /chat/completions. Укажите ключ в заголовке Authorization: Bearer и передайте JSON с model и messages.",
    docs: "https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.httprequest/",
  },
  {
    name: "Dify",
    kind: "платформа",
    guide:
      "Установите провайдера OpenAI-API-compatible, добавьте модель типа LLM и заполните её имя, API Key и API Base URL.",
    docs: "https://marketplace.dify.ai/plugin/langgenius/openai_api_compatible",
  },
  {
    name: "Свой сервис",
    kind: "API",
    guide:
      "Укажите Base URL и ключ в настройках клиента OpenAI. Вызывайте /chat/completions, передавая ID модели в поле model.",
  },
];

const systems = ["Windows", "Mac"] as const;
type OS = (typeof systems)[number];

const OsPicker = ({ os, onChange }: { os: OS; onChange: (os: OS) => void }) => (
  <div
    aria-label="Операционная система"
    className="seg"
    style={{ alignSelf: "flex-start" }}
  >
    {systems.map((name) => (
      <button
        aria-pressed={os === name}
        key={name}
        onClick={() => onChange(name)}
        type="button"
      >
        {name}
      </button>
    ))}
  </div>
);

const ToolDownload = ({
  base,
  model,
  os,
  quick = false,
  tool,
}: {
  base: string;
  model?: string;
  os: OS;
  quick?: boolean;
  tool: (typeof tools)[number];
}) => {
  const filename = `brovibe-setup-${os.toLowerCase()}.txt`;
  const lines = [
    `BroVibe · ${tool.name} · ${os}`,
    "",
    tool.guide,
    "",
    `Base URL: ${base}`,
    "API Key: <ВАШ_API_КЛЮЧ>",
    `Model ID: ${model ?? "<ID_МОДЕЛИ_ИЗ_КАТАЛОГА>"}`,
    tool.docs ?? "",
  ];
  const instructions = lines.join(os === "Windows" ? "\r\n" : "\n");
  return (
    <a
      className={quick ? "btn btn--primary" : "btn btn--primary btn--lg"}
      download={filename}
      href={`data:text/plain;charset=utf-8,${encodeURIComponent(instructions)}`}
      style={{ alignSelf: "flex-start" }}
    >
      <Icon name="download" size={quick ? 16 : 18} strokeWidth={2} />
      {quick ? `Скачать для ${os}` : "Скачать файл настройки"}
    </a>
  );
};

const Endpoint = ({ base }: { base: string }) => (
  <div className="endpoint">
    <span>Адрес API</span>
    <code title={base}>{base}</code>
    <CopyButton label="Копировать" value={base} />
  </div>
);

const currentBase = () =>
  typeof window === "undefined" ? "/v1" : `${window.location.origin}/v1`;

const toolLink = (index: number) => `#connect?tool=${index}`;

export const QuickSetup = () => {
  const query = useQuery(modelsQuery);
  const [toolIndex, setToolIndex] = useState(0);
  const [os, setOS] = useState<OS>("Windows");
  const base = currentBase();
  const model = query.data?.[0]?.id;
  const tool = tools[toolIndex];
  return (
    <Tabs.Root asChild className="card quick-setup" defaultValue="tool">
      <section>
        <div className="card__head">
          <h3>Подключить за 1 минуту</h3>
          <Tabs.List aria-label="Способ подключения" className="tabs-pill">
            <Tabs.Trigger value="tool">Инструмент</Tabs.Trigger>
            <Tabs.Trigger value="dev">Для разработчиков</Tabs.Trigger>
          </Tabs.List>
        </div>
        <Tabs.Content className="quick-developer" value="dev">
          <Endpoint base={base} />
          <pre className="code">
            {curlCommand(base, "<ВАШ_API_КЛЮЧ>", model)}
          </pre>
        </Tabs.Content>
        <Tabs.Content className="quick-tool" value="tool">
          <div className="chips">
            {tools.map(
              ({ name }, index) =>
                (index < 6 || index === tools.length - 1) && (
                  <button
                    aria-pressed={toolIndex === index}
                    className="chip chip--tool"
                    key={name}
                    onClick={() => setToolIndex(index)}
                    type="button"
                  >
                    {name}
                  </button>
                )
            )}
          </div>
          <div className="overview-download">
            <OsPicker onChange={setOS} os={os} />
            <ToolDownload base={base} model={model} os={os} quick tool={tool} />
          </div>
          <span className="muted" style={{ fontSize: 13 }}>
            {tool.unavailable
              ? `Прямое подключение ${tool.name} пока недоступно. `
              : "В файле — адрес API и шаги настройки. "}
            <a href={toolLink(toolIndex)}>Открыть инструкцию</a>
          </span>
        </Tabs.Content>
      </section>
    </Tabs.Root>
  );
};

export const Connect = ({
  secret,
  onSecretChange,
}: {
  secret: string;
  onSecretChange: (value: string) => void;
}) => {
  const query = useQuery(modelsQuery);
  const [toolIndex, setToolIndex] = useState(() => {
    const [, queryString] = window.location.hash.split("?");
    const index = Number(new URLSearchParams(queryString).get("tool"));
    return Number.isInteger(index) && tools[index] ? index : 0;
  });
  const [os, setOS] = useState<OS>("Windows");
  const [manual, setManual] = useState(!!secret);
  const [selected, setSelected] = useState("");
  const models = query.data ?? [];
  const model = models.find(({ id }) => id === selected) ?? models[0];
  const tool = tools[toolIndex];
  const service = toolIndex === tools.length - 1;
  const base = currentBase();
  const key = secret.trim();
  const invalid = !!key && !/^[!-~]+$/u.test(key);
  const command = curlCommand(
    base,
    key && !invalid ? key : "<ВАШ_API_КЛЮЧ>",
    model?.id
  );
  const prompt = `Подключи мой сервис к BroVibe по OpenAI Chat Completions. Base URL: ${base}. Модель: ${model?.id ?? "<ID_МОДЕЛИ>"}. Возьми ключ из переменной BROVIBE_API_KEY.`;

  return (
    <>
      <p className="muted" style={{ margin: 0, maxWidth: 640 }}>
        Выберите инструмент — инструкция откроется с вашим адресом API.
      </p>
      <div className="tiles">
        {tools.map(({ name, kind }, index) => (
          <button
            aria-pressed={toolIndex === index}
            className="tile-btn"
            key={name}
            onClick={() => setToolIndex(index)}
            type="button"
          >
            <small>{kind}</small>
            <b>{name}</b>
          </button>
        ))}
      </div>
      <section className="card guide">
        <div className="guide__main">
          <h3>{tool.name}</h3>
          {service ? (
            <div className="connect-flow">
              <p style={{ margin: 0, color: "var(--ink-2)" }}>
                Отдайте промпт своему ИИ-помощнику, чтобы переключить сервис на
                BroVibe.
              </p>
              <div className="prompt-box">
                <div>{prompt}</div>
                <footer>
                  <CopyButton
                    className="btn btn--dark"
                    label="Скопировать промпт"
                    value={prompt}
                  />
                </footer>
              </div>
            </div>
          ) : (
            <div className="connect-flow">
              <OsPicker onChange={setOS} os={os} />
              <ToolDownload base={base} model={model?.id} os={os} tool={tool} />
              <ol className="steps">
                <li>
                  Скачайте файл{" "}
                  <span className="mono">
                    brovibe-setup-{os.toLowerCase()}.txt
                  </span>
                  .
                </li>
                <li>{tool.guide}</li>
                {tool.docs && (
                  <li>
                    <a href={tool.docs}>Документация {tool.name}</a>
                  </li>
                )}
              </ol>
            </div>
          )}
          <div className="disclosure">
            <button
              aria-expanded={manual}
              onClick={() => setManual(!manual)}
              type="button"
            >
              Настроить запрос вручную<span>{manual ? "−" : "+"}</span>
            </button>
            {manual && (
              <div className="disclosure__body">
                <Endpoint base={base} />
                <label className="field">
                  <span className="label">Секретный API-ключ</span>
                  <input
                    aria-describedby="connect-key-hint"
                    aria-invalid={invalid || undefined}
                    autoComplete="off"
                    className="input"
                    onChange={(event) =>
                      onSecretChange(event.currentTarget.value)
                    }
                    placeholder="brovibe_…"
                    spellCheck={false}
                    type="password"
                    value={secret}
                  />
                </label>
                <small className="muted" id="connect-key-hint">
                  {invalid
                    ? "Вставьте ключ без пробелов и переносов строк."
                    : "При выходе из раздела поле очистится."}
                </small>
                <a href="#keys">Выпустить API-ключ</a>
                <QueryState query={query} />
                {!!models.length && (
                  <label className="field">
                    <span className="label">Модель</span>
                    <select
                      className="input"
                      onChange={(event) =>
                        setSelected(event.currentTarget.value)
                      }
                      value={model?.id}
                    >
                      {models.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name} · {item.id}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <pre aria-label="Пример запроса cURL" className="code">
                  {command}
                </pre>
                {key && !invalid && (
                  <CopyButton label="Скопировать команду" value={command} />
                )}
              </div>
            )}
          </div>
        </div>
        <div className="guide__side">
          <div className="video connect-video">
            <small>&gt; &lt; видео</small>
            <span aria-hidden="true">
              <Icon name="play" size={22} style={{ color: "#141413" }} />
            </span>
            <p>Видео пока недоступно</p>
          </div>
          <span className="muted" style={{ fontSize: 14 }}>
            Не получилось?{" "}
            <a href="#support" style={{ fontWeight: 600 }}>
              Написать в поддержку
            </a>
          </span>
        </div>
      </section>
    </>
  );
};
