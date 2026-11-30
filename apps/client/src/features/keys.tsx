import { api, keysQuery } from "@client/api";
import type { Key } from "@client/api";
import { CopyButton } from "@client/components/copy-button";
import { Icon } from "@client/components/icon";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { FormEvent, ReactNode } from "react";
import { useEffect, useId, useRef, useState } from "react";

import { QueryState, Status } from "@/components/feedback";
import { formData } from "@/components/forms";
import { dateLabel } from "@/lib/format";
import { useAction } from "@/lib/use-action";

const KeyDialog = ({
  busy,
  children,
  close,
  drawer,
  title,
}: {
  busy: boolean;
  children: ReactNode;
  close: () => void;
  drawer?: boolean;
  title: string;
}) => {
  const element = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = element.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions -- Escape dismisses the native dialog.
    <dialog
      aria-labelledby={titleId}
      className={drawer ? "key-drawer" : "key-dialog"}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) {
          close();
        }
      }}
      onClick={(event) => {
        if (!busy && event.target === event.currentTarget) {
          close();
        }
      }}
      ref={element}
    >
      <div className={drawer ? "drawer" : "modal"}>
        <header>
          <h2 id={titleId}>{title}</h2>
          {drawer && (
            <button
              aria-label="Закрыть"
              className="icon-btn"
              disabled={busy}
              onClick={close}
              style={{ background: "var(--soft)" }}
              type="button"
            >
              <Icon name="x" size={16} />
            </button>
          )}
        </header>
        {children}
      </div>
    </dialog>
  );
};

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
  const [secret, setSecret] = useState("");
  const secretField = useRef<HTMLElement>(null);
  const inputId = useId();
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
    <KeyDialog
      busy={issue.busy}
      close={close}
      title={secret ? "Ключ готов" : "Новый ключ"}
    >
      {secret ? (
        <>
          <div className="warn">
            <Icon name="warn" size={18} />
            Ключ показывается один раз — сохраните его. Потом можно будет только
            создать новый.
          </div>
          <code className="secret" ref={secretField} tabIndex={-1}>
            {secret}
          </code>
          <div className="modal__actions">
            <button
              className="btn btn--outline"
              disabled={issue.busy}
              onClick={close}
              type="button"
            >
              Готово
            </button>
            <CopyButton label="Скопировать" value={secret} />
            <button
              className="btn btn--primary"
              onClick={() => onConnect(secret)}
              type="button"
            >
              Подключить к инструменту
            </button>
          </div>
        </>
      ) : (
        <form className="key-form" onSubmit={create}>
          <div className="field">
            <label htmlFor={inputId}>Название</label>
            <input
              className="input"
              defaultValue="Claude Code — ноутбук"
              id={inputId}
              maxLength={160}
              name="name"
              onFocus={(event) => event.currentTarget.select()}
              required
            />
            <span className="muted" style={{ fontSize: 12 }}>
              Чтобы потом понимать, откуда идёт расход
            </span>
          </div>
          <div className="modal__actions">
            <button
              className="btn btn--outline"
              disabled={issue.busy}
              onClick={close}
              type="button"
            >
              Отмена
            </button>
            <button
              className="btn btn--primary"
              disabled={issue.busy}
              type="submit"
            >
              Создать
            </button>
          </div>
        </form>
      )}
      <Status error={issue.error} />
    </KeyDialog>
  );
};

const KeySettings = ({
  item,
  close,
  refresh,
}: {
  item: Key;
  close: () => void;
  refresh: () => Promise<void>;
}) => {
  const [confirming, setConfirming] = useState(false);
  const revoke = useAction();
  return (
    <KeyDialog busy={revoke.busy} close={close} drawer title={item.name}>
      <div className="field">
        <span className="label">Ключ</span>
        <span className="mono">{item.prefix}…</span>
      </div>
      <div className="field">
        <span className="label">Создан, UTC</span>
        <time dateTime={item.createdAt}>{dateLabel(item.createdAt)}</time>
      </div>
      <div className="field">
        <span className="label">Статус</span>
        <span>{item.revokedAt ? "Выключен" : "Активен"}</span>
      </div>
      {confirming && (
        <p className="warn">
          Приложения с этим ключом потеряют доступ к API. История запросов
          сохранится.
        </p>
      )}
      <Status error={revoke.error} />
      <footer>
        {!item.revokedAt && (
          <button
            className="btn btn--link"
            disabled={revoke.busy}
            onClick={() => {
              if (!confirming) {
                setConfirming(true);
                return;
              }
              void revoke.run(async () => {
                await api(`/keys/${item.id}/revoke`, { method: "POST" });
                await refresh();
                close();
              });
            }}
            style={{ color: "var(--danger)", padding: "10px 0" }}
            type="button"
          >
            {confirming ? "Подтвердить отзыв" : "Отозвать ключ"}
          </button>
        )}
        <button
          className="btn btn--outline"
          disabled={revoke.busy}
          onClick={close}
          type="button"
        >
          Закрыть
        </button>
      </footer>
    </KeyDialog>
  );
};

export const Keys = ({
  createInitially = false,
  onConnect,
}: {
  createInitially?: boolean;
  onConnect: (secret: string) => void;
}) => {
  const query = useQuery(keysQuery);
  const client = useQueryClient();
  const [item, setItem] = useState<Key | null>(null);
  const [creating, setCreating] = useState(createInitially);
  const refresh = () =>
    client.invalidateQueries({ queryKey: keysQuery.queryKey });
  const openCreate = () => setCreating(true);
  return (
    <>
      <div className="keys-toolbar">
        <p className="muted" style={{ margin: 0 }}>
          Один ключ подходит ко всем моделям. Для каждого инструмента лучше
          отдельный — так проще видеть расход.
        </p>
        <button
          aria-haspopup="dialog"
          className="btn btn--primary"
          onClick={openCreate}
          type="button"
        >
          + Создать ключ
        </button>
      </div>
      <QueryState query={query} />
      {query.data?.length === 0 && (
        <div className="empty">
          <span className="key-icon">
            <Icon name="keys" size={24} />
          </span>
          <b>Ключей пока нет</b>
          <span className="muted" style={{ fontSize: 14 }}>
            Создайте ключ и вставьте его в свой инструмент или сервис.
          </span>
          <button
            aria-haspopup="dialog"
            className="btn btn--primary"
            onClick={openCreate}
            style={{ marginTop: 6 }}
            type="button"
          >
            Создать первый ключ
          </button>
        </div>
      )}
      {!!query.data?.length && (
        <section
          aria-label="Мои API-ключи"
          className="table-wrap"
          // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- Keyboard scrolling across the table.
        >
          <table className="t" style={{ minWidth: 820 }}>
            <thead>
              <tr>
                <th scope="col">Название</th>
                <th scope="col">Ключ</th>
                <th scope="col">Создан, UTC</th>
                <th scope="col">Использован</th>
                <th scope="col">Расход / лимит</th>
                <th scope="col">Статус</th>
                <th scope="col">
                  <span className="sr-only">Действия</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {query.data.map((key) => (
                <tr key={key.id}>
                  <td>
                    <b style={{ fontWeight: 600 }}>{key.name}</b>
                  </td>
                  <td className="mono">{key.prefix}…</td>
                  <td className="muted">
                    <time dateTime={key.createdAt}>
                      {dateLabel(key.createdAt)}
                    </time>
                  </td>
                  <td className="muted">—</td>
                  <td className="mono">—</td>
                  <td>
                    <span
                      className={key.revokedAt ? "badge" : "badge badge--ok"}
                    >
                      {key.revokedAt ? "Выключен" : "Активен"}
                    </span>
                  </td>
                  <td>
                    <button
                      aria-haspopup="dialog"
                      aria-label={`Настроить ключ ${key.name}`}
                      className="btn btn--outline btn--sm"
                      onClick={() => setItem(key)}
                      type="button"
                    >
                      Настроить
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
      {creating && (
        <CreateKey
          close={() => setCreating(false)}
          onConnect={(secret) => {
            setCreating(false);
            onConnect(secret);
          }}
          refresh={refresh}
        />
      )}
      {item && (
        <KeySettings
          close={() => setItem(null)}
          item={item}
          refresh={refresh}
        />
      )}
    </>
  );
};
