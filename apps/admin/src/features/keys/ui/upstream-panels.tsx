import {
  Check,
  CircleAlert,
  ListTree,
  LoaderCircle,
  Power,
  RadioTower,
  RefreshCw,
} from "lucide-react";
import type { ComponentProps, ReactNode, RefObject } from "react";

import type { ProviderConnector, UpstreamKey } from "@/api";
import { QueryState, Status } from "@/components/feedback";
import { Button } from "@/components/ui/button";
import { digits } from "@/lib/format";

import { DateValue, EmptyKeys, KeyIdentity } from "./key-details";

const upstreamStates: Record<UpstreamKey["state"], string> = {
  active: "Активен",
  disabled: "Отключён",
  draft: "Черновик",
  tested: "Проверен",
};

const testFailureLabels: Record<string, string> = {
  invalid_upstream_response:
    "Поставщик вернул некорректный каталог. Проверьте адрес закупочного API.",
  upstream_access_denied:
    "Поставщик отклонил ключ. Проверьте права в кабинете поставщика.",
  upstream_budget_exhausted:
    "Достигнут лимит закупочного бюджета. Проверьте лимиты в кабинете поставщика.",
  upstream_redirect:
    "Поставщик вернул перенаправление. Проверьте адрес закупочного API.",
  upstream_timeout: "Поставщик не ответил вовремя. Повторите проверку.",
  upstream_unavailable: "Закупочный API недоступен. Повторите проверку.",
};

const probeFailed = (result: string | null) =>
  result !== null && result !== "ok" && result !== "checking";

const probeLabel = (result: string | null) => {
  if (result === "checking") {
    return "Проверяем каталог…";
  }
  if (result === "ok") {
    return "Доступ подтверждён";
  }
  return result ? "Проверка не пройдена" : "Ещё не проверен";
};

const ProbeIssue = ({ result }: { result: string | null }) =>
  result && probeFailed(result) ? (
    <p className="keys-probe-issue">
      <CircleAlert aria-hidden="true" />
      {testFailureLabels[result] ??
        "Не удалось проверить ключ. Повторите проверку."}
    </p>
  ) : null;

const ProbeValue = ({
  credential,
  pending,
}: {
  credential: UpstreamKey;
  pending: boolean;
}) => (
  <dd
    className="keys-probe"
    data-failed={!pending && probeFailed(credential.testResult)}
  >
    <span>{probeLabel(pending ? "checking" : credential.testResult)}</span>
    {credential.testedAt && <DateValue value={credential.testedAt} />}
  </dd>
);

export type UpstreamOperation = "activate" | "disable";

export const UpstreamActions = ({
  busy,
  checking,
  check,
  credential,
  openCatalog,
  openChange,
}: {
  busy: boolean;
  checking: boolean;
  check: () => void;
  credential: UpstreamKey;
  openCatalog: (trigger: HTMLButtonElement) => void;
  openChange: (
    trigger: HTMLButtonElement,
    operation: UpstreamOperation
  ) => void;
}) => {
  const active = credential.state === "active";
  const tested = credential.testResult === "ok";
  const OperationIcon = active ? Power : Check;
  return (
    <div className="keys-row-actions">
      <Button
        aria-disabled={busy || undefined}
        onClick={check}
        type="button"
        variant="outline"
      >
        {checking ? (
          <LoaderCircle aria-hidden="true" className="keys-spinner" />
        ) : (
          <RefreshCw aria-hidden="true" />
        )}
        Проверить<span className="sr-only"> ключ {credential.name}</span>
      </Button>
      {tested && (
        <Button
          onClick={(event) => openCatalog(event.currentTarget)}
          type="button"
          variant="outline"
        >
          <ListTree aria-hidden="true" />
          Открыть каталог
          <span className="sr-only"> ключа {credential.name}</span>
        </Button>
      )}
      {(active || (credential.state === "tested" && tested)) && (
        <Button
          aria-disabled={busy || undefined}
          className={active ? undefined : "keys-activate"}
          onClick={(event) => {
            if (!busy) {
              openChange(event.currentTarget, active ? "disable" : "activate");
            }
          }}
          type="button"
          variant="outline"
        >
          <OperationIcon aria-hidden="true" />
          {active ? "Отключить" : "Активировать"}
          <span className="sr-only"> ключ {credential.name}</span>
        </Button>
      )}
    </div>
  );
};

export const ConnectionPanel = ({
  actions,
  active,
  checking,
  hasCandidates,
  providerName,
  titleRef,
}: {
  actions?: ReactNode;
  active?: UpstreamKey;
  checking: boolean;
  hasCandidates: boolean;
  providerName?: string;
  titleRef: RefObject<HTMLHeadingElement | null>;
}) => (
  <section
    aria-labelledby="keys-connection-title"
    className="keys-panel keys-connection"
    data-active={!!active}
  >
    <div className="keys-connection-main">
      <span aria-hidden="true" className="keys-icon keys-connection-icon">
        <RadioTower />
      </span>
      <div>
        <h2 id="keys-connection-title" ref={titleRef} tabIndex={-1}>
          {active ? "Активное подключение" : "Нет активного подключения"}
        </h2>
        {active ? (
          <p className="keys-active-name">
            {providerName && `${providerName} · `}
            {active.name} <code>{active.mask}</code>
          </p>
        ) : (
          <p className="keys-caption">
            {hasCandidates
              ? "Проверьте сохранённый ключ и активируйте его, чтобы шлюз принимал запросы."
              : "Добавьте ключ поставщика, проверьте доступ к каталогу и активируйте ключ."}
          </p>
        )}
      </div>
    </div>
    {active && (
      <>
        <dl className="keys-meta keys-active-meta">
          <div>
            <dt>Моделей в каталоге</dt>
            <dd className="keys-catalog-count">
              {digits.format(active.catalog.length)}
            </dd>
          </div>
          <div>
            <dt>Последняя проверка</dt>
            <ProbeValue credential={active} pending={checking} />
          </div>
        </dl>
        {actions}
        {!checking && <ProbeIssue result={active.testResult} />}
      </>
    )}
  </section>
);

export const UpstreamInventory = ({
  actions,
  active,
  currentCheck,
  error,
  notice,
  providers,
  query,
}: {
  actions: (key: UpstreamKey) => ReactNode;
  active?: UpstreamKey;
  currentCheck: string | null;
  error: Error | null;
  notice: string;
  providers: ProviderConnector[];
  query: ComponentProps<typeof QueryState>["query"] & { data?: UpstreamKey[] };
}) => {
  const candidates = query.data?.filter((key) => key.id !== active?.id);
  return (
    <section
      aria-labelledby="upstream-inventory-title"
      className="keys-panel keys-inventory"
    >
      <header className="keys-inventory-head">
        <h2 id="upstream-inventory-title">
          {active ? "Другие закупочные ключи" : "Сохранённые ключи"}
        </h2>
      </header>
      <div className="keys-feedback">
        <Status error={error} message={notice} />
      </div>
      <QueryState query={query} />
      {candidates?.length === 0 && (
        <EmptyKeys
          description={
            active
              ? "Добавьте и проверьте ключ, если планируете сменить подключение."
              : "Добавьте ключ из кабинета поставщика."
          }
          title={
            active ? "Других ключей нет" : "Закупочные ключи ещё не добавлены"
          }
        />
      )}
      {!!candidates?.length && (
        <ul className="keys-list">
          {candidates.map((key) => (
            <li className="keys-record keys-upstream-record" key={key.id}>
              <KeyIdentity mask={key.mask} name={key.name} />
              <span
                className="keys-pill"
                data-tone={key.state === "tested" ? "positive" : "neutral"}
              >
                {upstreamStates[key.state]}
              </span>
              <dl className="keys-meta">
                <div>
                  <dt>Подключение</dt>
                  <dd>
                    {providers.find(({ id }) => id === key.connectorId)?.name ??
                      "Требуется привязка"}
                  </dd>
                </div>
                <div>
                  <dt>Проверка</dt>
                  <ProbeValue
                    credential={key}
                    pending={currentCheck === key.id}
                  />
                </div>
              </dl>
              {actions(key)}
              {currentCheck !== key.id && (
                <ProbeIssue result={key.testResult} />
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};
