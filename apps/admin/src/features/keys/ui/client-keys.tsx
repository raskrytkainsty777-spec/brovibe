import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, KeyRound, LoaderCircle, Plus } from "lucide-react";
import { useRef, useState } from "react";
import type { FormEvent } from "react";

import { api, clientKeysQuery } from "@/api";
import type { ClientKey } from "@/api";
import { QueryState, Status } from "@/components/feedback";
import { Field, formData } from "@/components/forms";
import { closeModal, Modal } from "@/components/modal";
import { Button } from "@/components/ui/button";
import { digits } from "@/lib/format";
import { useAction } from "@/lib/use-action";

import { ConfirmKey } from "./confirm-key";
import { DateValue, EmptyKeys, focusNext, KeyIdentity } from "./key-details";

import "./keys.css";

const IssuedKey = ({
  secret,
  close,
}: {
  secret: string;
  close: () => void;
}) => {
  const action = useAction();
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(secret);
    } catch {
      throw new Error("Выделите секрет в поле и скопируйте его вручную.");
    }
  };

  return (
    <Modal
      action={
        <Button
          aria-disabled={action.busy || undefined}
          onClick={() => {
            if (!action.busy) {
              void action.run(copy, "Ключ скопирован");
            }
          }}
          type="button"
        >
          <Copy aria-hidden="true" /> Скопировать ключ
        </Button>
      }
      className="keys-dialog"
      close={close}
      title="Клиентский ключ выпущен"
    >
      <p className="keys-caption">
        Сохраните секрет сейчас. После закрытия останется только маска ключа.
      </p>
      <label className="field keys-secret-field">
        Секрет клиентского ключа
        <textarea
          onFocus={(event) => event.currentTarget.select()}
          readOnly
          rows={3}
          spellCheck={false}
          value={secret}
        />
      </label>
      <Status error={action.error} message={action.message} />
    </Modal>
  );
};

export const ClientKeys = () => {
  const query = useQuery(clientKeysQuery);
  const queryClient = useQueryClient();
  const issue = useAction();
  const [secret, setSecret] = useState<string | null>(null);
  const [revoking, setRevoking] = useState<ClientKey | null>(null);
  const [revokeNotice, setRevokeNotice] = useState("");
  const issueButton = useRef<HTMLButtonElement>(null);
  const revokeButton = useRef<HTMLButtonElement>(null);
  const inventory = useRef<HTMLHeadingElement>(null);
  const activeCount = query.data?.filter((key) => !key.revokedAt).length ?? 0;

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: clientKeysQuery.queryKey });
  };

  const create = (event: FormEvent<HTMLFormElement>) => {
    const form = event.currentTarget;
    const data = formData(event);
    if (issue.busy) {
      return;
    }
    setRevokeNotice("");
    void issue.run(async () => {
      const issued = await api<{ secret: string }>("/client-keys", "POST", {
        name: data.get("name"),
        ownerLabel: data.get("ownerLabel"),
      });
      form.reset();
      setSecret(issued.secret);
      await refresh();
    }, "Клиентский ключ выпущен");
  };

  return (
    <div className="keys-workspace">
      <section
        aria-labelledby="client-issue-title"
        className="keys-panel keys-compose"
      >
        <header className="keys-panel-title">
          <span aria-hidden="true" className="keys-icon keys-icon-accent">
            <KeyRound />
          </span>
          <div>
            <h2 id="client-issue-title">Новый клиентский ключ</h2>
            <p className="keys-caption">
              Секрет для доступа к шлюзу будет показан один раз.
            </p>
          </div>
        </header>
        <form aria-busy={issue.busy} className="keys-form" onSubmit={create}>
          <Field
            label="Владелец"
            name="ownerLabel"
            placeholder="Команда аналитики"
            required
          />
          <Field
            label="Имя ключа"
            name="name"
            placeholder="Тестовый доступ"
            required
          />
          <Button
            aria-disabled={issue.busy || undefined}
            ref={issueButton}
            type="submit"
          >
            {issue.busy ? (
              <LoaderCircle aria-hidden="true" className="keys-spinner" />
            ) : (
              <Plus aria-hidden="true" />
            )}
            Выпустить ключ
          </Button>
        </form>
        <div className="keys-feedback">
          <Status
            error={issue.error}
            message={issue.busy ? "Выпускаем ключ…" : issue.message}
          />
        </div>
      </section>

      <section
        aria-labelledby="client-inventory-title"
        className="keys-panel keys-inventory"
      >
        <header className="keys-inventory-head">
          <h2 id="client-inventory-title" ref={inventory} tabIndex={-1}>
            Выданные ключи
          </h2>
          {!!query.data?.length && (
            <p
              className="keys-inventory-count"
              aria-label={`Действуют ${digits.format(activeCount)} из ${digits.format(query.data.length)} ключей`}
            >
              <span aria-hidden="true" className="keys-dot" />
              Действуют {digits.format(activeCount)} из{" "}
              {digits.format(query.data.length)}
            </p>
          )}
        </header>
        <div className="keys-feedback">
          <Status message={revokeNotice} />
        </div>
        <QueryState query={query} />
        {query.data?.length === 0 && (
          <EmptyKeys
            description="Выпустите ключ, чтобы дать клиенту доступ к шлюзу."
            title="Ключи пока не выданы"
          />
        )}
        {!!query.data?.length && (
          <ul className="keys-list">
            {query.data.map((key) => (
              <li className="keys-record" key={key.id}>
                <KeyIdentity mask={`${key.prefix}…`} name={key.name} />
                <dl className="keys-meta keys-client-meta">
                  <div>
                    <dt>Владелец</dt>
                    <dd>{key.ownerLabel}</dd>
                  </div>
                  <div>
                    <dt>Создан</dt>
                    <dd>
                      <DateValue value={key.createdAt} />
                    </dd>
                  </div>
                </dl>
                <div className="keys-status-group">
                  <span
                    className="keys-pill"
                    data-tone={key.revokedAt ? "neutral" : "positive"}
                  >
                    {key.revokedAt ? "Отозван" : "Действует"}
                  </span>
                  {key.revokedAt && <DateValue value={key.revokedAt} />}
                </div>
                <div className="keys-row-actions">
                  {!key.revokedAt && (
                    <Button
                      onClick={(event) => {
                        revokeButton.current = event.currentTarget;
                        setRevoking(key);
                        setRevokeNotice("");
                      }}
                      type="button"
                      variant="outline"
                    >
                      Отозвать<span className="sr-only"> ключ {key.name}</span>
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {secret && (
        <IssuedKey
          close={() => {
            setSecret(null);
            focusNext(issueButton.current, inventory.current);
          }}
          secret={secret}
        />
      )}
      {revoking && (
        <ConfirmKey
          close={() => {
            setRevoking(null);
            focusNext(revokeButton.current, inventory.current);
          }}
          confirm={async (dialog) => {
            await api(`/client-keys/${revoking.id}/revoke`, "POST");
            await refresh();
            await closeModal(dialog);
            setRevoking(null);
            setRevokeNotice("Ключ отозван");
            focusNext(inventory.current);
          }}
          destructive
          submitLabel="Отозвать ключ"
          title={`Отозвать ключ «${revoking.name}»?`}
        >
          Ключ потеряет доступ к шлюзу. История запросов останется в журнале.
        </ConfirmKey>
      )}
    </div>
  );
};
