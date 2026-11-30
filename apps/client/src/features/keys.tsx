import { api, keysQuery } from "@client/api";
import type { Key } from "@client/api";
import { CopyButton } from "@client/components/copy-button";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { KeyRound, Plus } from "lucide-react";
import type { FormEvent } from "react";
import { useEffect, useId, useRef, useState } from "react";

import { QueryState, Status } from "@/components/feedback";
import { Field, formData } from "@/components/forms";
import { closeModal, Modal } from "@/components/modal";
import { Button } from "@/components/ui/button";
import { ConfirmKey } from "@/features/keys/ui/confirm-key";
import { dateLabel } from "@/lib/format";
import { useAction } from "@/lib/use-action";

const CreateKey = ({
  close,
  onConnect,
  refresh,
}: {
  close: () => void;
  onConnect: (secret: string) => void;
  refresh: () => Promise<void>;
}) => {
  const issue = useAction();
  const formId = useId();
  const [secret, setSecret] = useState("");
  const secretField = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (secret) {
      secretField.current?.focus();
    }
  }, [secret]);
  const create = (event: FormEvent<HTMLFormElement>) => {
    const data = formData(event);
    void issue.run(async () => {
      const result = await api<{ secret: string }>("/keys", {
        method: "POST",
        body: JSON.stringify({ name: data.get("name") }),
      });
      setSecret(result.secret);
      await refresh();
    }, "");
  };
  return (
    <Modal
      className="new-key-dialog"
      busy={issue.busy}
      cancelLabel={secret ? "Готово" : "Отменить"}
      close={close}
      title={secret ? "Ключ создан" : "Создать API-ключ"}
      action={
        secret ? (
          <Button type="button" onClick={() => onConnect(secret)}>
            Подключить с этим ключом
          </Button>
        ) : (
          <Button type="submit" form={formId} disabled={issue.busy}>
            Создать ключ
          </Button>
        )
      }
    >
      {secret ? (
        <>
          <p>
            Скопируйте секрет и сохраните его. После закрытия будет виден только
            префикс.
          </p>
          <label className="field">
            Секретный ключ
            <textarea
              ref={secretField}
              readOnly
              rows={2}
              spellCheck={false}
              value={secret}
              onFocus={(event) => event.currentTarget.select()}
            />
          </label>
          <CopyButton label="Скопировать ключ" value={secret} />
        </>
      ) : (
        <form id={formId} onSubmit={create}>
          <Field
            label="Имя ключа"
            maxLength={160}
            name="name"
            placeholder="Например, бот поддержки"
            required
          />
          <p className="key-field-help">
            Имя будет видно в истории запросов приложения.
          </p>
        </form>
      )}
      <Status error={issue.error} />
    </Modal>
  );
};

export const Keys = ({
  onConnect,
}: {
  onConnect: (secret: string) => void;
}) => {
  const query = useQuery(keysQuery);
  const client = useQueryClient();
  const [revoking, setRevoking] = useState<Key | null>(null);
  const [creating, setCreating] = useState(false);
  const [notice, setNotice] = useState("");
  const createButton = useRef<HTMLButtonElement>(null);
  const refresh = () =>
    client.invalidateQueries({ queryKey: keysQuery.queryKey });
  return (
    <div className="detail-page">
      <section className="key-records record-frame">
        <header className="record-toolbar">
          <div className="record-heading">
            <KeyRound aria-hidden="true" />
            <div>
              <h2>Ключи приложений</h2>
              <p>Полный ключ виден только в момент создания.</p>
            </div>
          </div>
          <Button
            ref={createButton}
            type="button"
            aria-haspopup="dialog"
            onClick={() => {
              setNotice("");
              setCreating(true);
            }}
          >
            <Plus aria-hidden="true" />
            Создать ключ
          </Button>
        </header>
        <Status message={notice} />
        <table className="detail-grid key-table" aria-label="Мои API-ключи">
          <thead>
            <tr>
              <th scope="col">Имя и префикс</th>
              <th scope="col" className="key-date-col">
                Создан, UTC
              </th>
              <th scope="col" className="key-status-col">
                Статус
              </th>
              <th scope="col" className="key-action-col">
                Действия
              </th>
            </tr>
          </thead>
          <tbody>
            {query.data?.map((key) => {
              const date = (
                <time dateTime={key.createdAt}>{dateLabel(key.createdAt)}</time>
              );
              const status = (
                <span
                  className="key-state"
                  data-active={!key.revokedAt || undefined}
                >
                  {key.revokedAt ? "Отозван" : "Действует"}
                </span>
              );
              return (
                <tr key={key.id}>
                  <td className="key-identity">
                    <strong>{key.name}</strong>
                    <code className="key-line">{key.prefix}…</code>
                    <small className="key-mobile-date">Создан {date} UTC</small>
                    <div className="key-mobile-status">{status}</div>
                  </td>
                  <td className="key-date-col">{date}</td>
                  <td className="key-status-col">{status}</td>
                  <td className="key-action-col">
                    {!key.revokedAt && (
                      <Button
                        onClick={() => setRevoking(key)}
                        size="sm"
                        type="button"
                        variant="outline"
                      >
                        Отозвать
                        <span className="sr-only"> ключ {key.name}</span>
                      </Button>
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
            <KeyRound aria-hidden="true" />
            <div>
              <h3>Ключей пока нет</h3>
              <p>Выпустите первый ключ для подключения к API.</p>
            </div>
          </div>
        )}
      </section>
      {creating && (
        <CreateKey
          close={() => setCreating(false)}
          onConnect={onConnect}
          refresh={refresh}
        />
      )}
      {revoking && (
        <ConfirmKey
          close={() => setRevoking(null)}
          confirm={async (dialog) => {
            await api(`/keys/${revoking.id}/revoke`, { method: "POST" });
            await refresh();
            await closeModal(dialog);
            setRevoking(null);
            setNotice("Ключ отозван");
            createButton.current?.focus();
          }}
          destructive
          submitLabel="Отозвать ключ"
          title={`Отозвать ключ «${revoking.name}»?`}
        >
          Приложения с этим ключом потеряют доступ к API. История их запросов
          сохранится.
        </ConfirmKey>
      )}
    </div>
  );
};
