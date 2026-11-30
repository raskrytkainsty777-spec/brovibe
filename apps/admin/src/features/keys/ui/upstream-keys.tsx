import { useQuery, useQueryClient } from "@tanstack/react-query";
import { LoaderCircle, Plus } from "lucide-react";
import { useRef, useState } from "react";
import type { FormEvent } from "react";

import { api, connectorsQuery, upstreamKeysQuery } from "@/api";
import type { UpstreamKey } from "@/api";
import { Status } from "@/components/feedback";
import { Field, formData } from "@/components/forms";
import { closeModal, Modal } from "@/components/modal";
import { Button } from "@/components/ui/button";
import { useAction } from "@/lib/use-action";

import { ConfirmKey } from "./confirm-key";
import { ConnectorSelect, LegacyBinding } from "./connectors/key-binding";
import { ConnectorPanel } from "./connectors/panel";
import { focusNext } from "./key-details";
import {
  ConnectionPanel,
  UpstreamActions,
  UpstreamInventory,
} from "./upstream-panels";
import type { UpstreamOperation } from "./upstream-panels";

import "./keys.css";

const changeDescription = (
  operation: UpstreamOperation,
  active?: UpstreamKey
) => {
  if (operation === "disable") {
    return "До активации другого ключа шлюз не примет новые запросы. Начатые запросы продолжатся.";
  }
  if (active) {
    return `Новые запросы пойдут через выбранный ключ. Ключ «${active.name}» будет отключён, а начатые запросы продолжатся.`;
  }
  return "Новые запросы будут использовать этот закупочный ключ.";
};

export const UpstreamKeys = () => {
  const query = useQuery(upstreamKeysQuery);
  const providers = useQuery(connectorsQuery);
  const profiles = providers.data?.items ?? [];
  const queryClient = useQueryClient();
  const add = useAction();
  const test = useAction();
  const [checkingId, setCheckingId] = useState<string | null>(null);
  const [pendingChange, setPendingChange] = useState<{
    key: UpstreamKey;
    operation: UpstreamOperation;
  } | null>(null);
  const [catalogId, setCatalogId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const connectionTitle = useRef<HTMLHeadingElement>(null);
  const dialogTrigger = useRef<HTMLButtonElement>(null);
  const active = query.data?.find((key) => key.state === "active");

  const catalog = query.data?.find((key) => key.id === catalogId);
  const busy = add.busy || test.busy;
  const currentCheck = test.busy ? checkingId : null;

  const refresh = async () => {
    await queryClient.invalidateQueries({
      queryKey: upstreamKeysQuery.queryKey,
    });
  };

  const create = (event: FormEvent<HTMLFormElement>) => {
    const form = event.currentTarget;
    const data = formData(event);
    if (busy) {
      return;
    }
    setNotice("");
    void add.run(async () => {
      await api("/upstream-keys", "POST", {
        name: data.get("name"),
        secret: data.get("secret"),
        connectorId: data.get("connectorId"),
      });
      form.reset();
      await refresh();
    }, "Ключ добавлен. Теперь проверьте доступ к каталогу.");
  };

  const check = (key: UpstreamKey) => {
    if (busy) {
      return;
    }
    setNotice("");
    setCheckingId(key.id);
    void test.run(async () => {
      const result = await api<UpstreamKey>(
        `/upstream-keys/${key.id}/test`,
        "POST"
      );
      await refresh();
      setNotice(
        result.testResult === "ok"
          ? `Доступ к каталогу «${key.name}» подтверждён.`
          : `Проверка ключа «${key.name}» не пройдена.`
      );
    }, "");
  };

  const closeDialog = () => {
    setCatalogId(null);
    setPendingChange(null);
    focusNext(dialogTrigger.current, connectionTitle.current);
  };

  const actions = (key: UpstreamKey) => {
    if (!key.connectorId) {
      return (
        <LegacyBinding credential={key} profiles={profiles} refresh={refresh} />
      );
    }
    return (
      <UpstreamActions
        busy={busy}
        check={() => check(key)}
        checking={currentCheck === key.id}
        credential={key}
        openCatalog={(trigger) => {
          dialogTrigger.current = trigger;
          setCatalogId(key.id);
        }}
        openChange={(trigger, operation) => {
          dialogTrigger.current = trigger;
          setPendingChange({ key, operation });
          setNotice("");
        }}
      />
    );
  };

  return (
    <div className="keys-workspace">
      {query.data && (
        <ConnectionPanel
          actions={active && actions(active)}
          active={active}
          checking={active?.id === currentCheck}
          hasCandidates={query.data.length > 0}
          providerName={
            profiles.find(({ id }) => id === active?.connectorId)?.name
          }
          titleRef={connectionTitle}
        />
      )}

      <ConnectorPanel />

      <section
        aria-labelledby="upstream-add-title"
        className="keys-panel keys-compose"
      >
        <header className="keys-panel-title">
          <span aria-hidden="true" className="keys-icon keys-icon-accent">
            <Plus />
          </span>
          <div>
            <h2 id="upstream-add-title">Новый закупочный ключ</h2>
            <p className="keys-caption">
              Возьмите секрет из кабинета поставщика. В панели останется его
              маска.
            </p>
          </div>
        </header>
        <form aria-busy={add.busy} className="keys-form" onSubmit={create}>
          <ConnectorSelect profiles={profiles} disabled={!profiles.length} />
          <Field
            label="Имя ключа"
            name="name"
            placeholder="Резервный ключ"
            required
          />
          <Field
            autoCapitalize="none"
            autoComplete="off"
            label="Закупочный секрет"
            name="secret"
            required
            spellCheck={false}
            type="password"
          />
          <Button
            aria-disabled={busy || undefined}
            disabled={!profiles.length}
            type="submit"
          >
            {add.busy ? (
              <LoaderCircle aria-hidden="true" className="keys-spinner" />
            ) : (
              <Plus aria-hidden="true" />
            )}{" "}
            Добавить ключ
          </Button>
        </form>
        <div className="keys-feedback">
          <Status
            error={add.error}
            message={add.busy ? "Сохраняем ключ…" : add.message}
          />
        </div>
      </section>

      <UpstreamInventory
        actions={actions}
        active={active}
        currentCheck={currentCheck}
        error={test.error}
        notice={notice}
        providers={profiles}
        query={query}
      />

      {catalog && (
        <Modal
          className="keys-dialog"
          close={closeDialog}
          title={`Каталог «${catalog.name}»`}
        >
          {catalog.catalog.length ? (
            <ul className="keys-catalog">
              {catalog.catalog.map((id) => (
                <li key={id}>
                  <code>{id}</code>
                </li>
              ))}
            </ul>
          ) : (
            <p className="keys-caption">В каталоге нет моделей.</p>
          )}
        </Modal>
      )}
      {pendingChange && (
        <ConfirmKey
          close={closeDialog}
          confirm={async (dialog) => {
            const { key, operation } = pendingChange;
            await api(`/upstream-keys/${key.id}/${operation}`, "POST");
            await refresh();
            await closeModal(dialog);
            setPendingChange(null);
            setNotice(
              operation === "activate"
                ? `Активирован ключ «${key.name}».`
                : "Закупочный ключ отключён."
            );
            focusNext(connectionTitle.current);
          }}
          destructive={pendingChange.operation === "disable"}
          submitLabel={
            pendingChange.operation === "disable"
              ? "Отключить ключ"
              : "Активировать ключ"
          }
          title={
            pendingChange.operation === "disable"
              ? `Отключить ключ «${pendingChange.key.name}»?`
              : `Активировать ключ «${pendingChange.key.name}»?`
          }
        >
          {changeDescription(pendingChange.operation, active)}
        </ConfirmKey>
      )}
    </div>
  );
};
