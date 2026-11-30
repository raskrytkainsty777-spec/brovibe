import { CopyButton } from "@client/components/copy-button";

import { curlCommand } from "./connect";

export const Docs = () => {
  const base = `${window.location.origin}/v1`;
  const catalog = curlCommand(base, "<ВАШ_API_КЛЮЧ>");
  const chat = curlCommand(base, "<ВАШ_API_КЛЮЧ>", "<ID_МОДЕЛИ>");

  return (
    <>
      <p className="muted" style={{ margin: 0, maxWidth: 640 }}>
        BroVibe принимает запросы в OpenAI-совместимом формате.{" "}
        <a href="#keys">Выпустите API-ключ</a> и укажите базовый адрес{" "}
        <code className="mono">{base}</code>.
      </p>
      <section className="card" style={{ display: "grid", gap: 12 }}>
        <h3>GET /v1/models</h3>
        <p className="muted" style={{ margin: 0 }}>
          Список доступных моделей и их точные идентификаторы.
        </p>
        <pre className="code">
          <code>{catalog}</code>
        </pre>
        <CopyButton label="Скопировать команду" value={catalog} />
      </section>
      <section className="card" style={{ display: "grid", gap: 12 }}>
        <h3>POST /v1/chat/completions</h3>
        <p className="muted" style={{ margin: 0 }}>
          Укажите идентификатор модели из каталога и передайте сообщения.
        </p>
        <pre className="code">
          <code>{chat}</code>
        </pre>
        <CopyButton label="Скопировать команду" value={chat} />
      </section>
    </>
  );
};
