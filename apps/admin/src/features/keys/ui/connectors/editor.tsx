import { useId, useState } from "react";
import type { FormEvent } from "react";

import { api } from "@/api";
import type { ConnectorKind, ProviderConnector } from "@/api";
import { Status } from "@/components/feedback";
import { Field, formData, Select } from "@/components/forms";
import { closeModal, Modal } from "@/components/modal";
import { Button } from "@/components/ui/button";
import { useAction } from "@/lib/use-action";

export const accountingModeLabels: Record<
  ProviderConnector["accountingMode"],
  string
> = {
  weighted: "По взвешенным токенам",
  manual: "Ручная сверка",
  provider: "По списаниям поставщика",
};

const ConnectorOptionsFields = ({
  profile,
}: {
  profile?: ProviderConnector;
}) => (
  <fieldset className="connector-options">
    <legend>Заголовки и тайм-ауты</legend>
    <div className="connector-fields">
      <Field
        label="Заголовок ID запроса"
        name="requestIdHeader"
        defaultValue={profile?.requestIdHeader ?? "x-request-id"}
        maxLength={120}
        required
      />
      <Field
        label="Заголовок взвешенных единиц"
        name="weightedUnitsHeader"
        defaultValue={profile?.weightedUnitsHeader ?? "x-weighted-units"}
        maxLength={120}
        required
      />
      <Field
        label="Ожидание заголовков, мс"
        name="headersTimeoutMs"
        type="number"
        min={1}
        max={600_000}
        defaultValue={profile?.headersTimeoutMs ?? 60_000}
        required
      />
      <Field
        label="Ожидание данных, мс"
        name="idleTimeoutMs"
        type="number"
        min={1}
        max={600_000}
        defaultValue={profile?.idleTimeoutMs ?? 45_000}
        required
      />
    </div>
    <label className="connector-check">
      <input
        name="weightedUnitsJsonFinal"
        type="checkbox"
        defaultChecked={profile?.weightedUnitsJsonFinal}
      />
      Заголовок с единицами окончательный для JSON
    </label>
    <label className="connector-check">
      <input
        name="weightedUnitsSseFinal"
        type="checkbox"
        defaultChecked={profile?.weightedUnitsSseFinal}
      />
      Заголовок с единицами окончательный для SSE
    </label>
  </fieldset>
);

export const ConnectorEditor = ({
  profile,
  kinds,
  close,
  saved,
}: {
  profile?: ProviderConnector;
  kinds: ConnectorKind[];
  close: () => void;
  saved: () => Promise<void>;
}) => {
  const id = useId();
  const action = useAction();
  const [kind, setKind] = useState(profile?.kind ?? kinds[0]?.id);
  const type = kinds.find((option) => option.id === kind);

  const save = (event: FormEvent<HTMLFormElement>) => {
    const data = formData(event);
    const dialog = event.currentTarget.closest("dialog");
    void action.run(async () => {
      const settings = {
        name: data.get("name"),
        accountingMode: data.get("accountingMode"),
        requestIdHeader: data.get("requestIdHeader"),
        weightedUnitsHeader: data.get("weightedUnitsHeader"),
        weightedUnitsJsonFinal: data.has("weightedUnitsJsonFinal"),
        weightedUnitsSseFinal: data.has("weightedUnitsSseFinal"),
        headersTimeoutMs: Number(data.get("headersTimeoutMs")),
        idleTimeoutMs: Number(data.get("idleTimeoutMs")),
      };
      await (profile
        ? api(`/connectors/${profile.id}`, "PUT", {
            ...settings,
            version: profile.version,
          })
        : api("/connectors", "POST", {
            ...settings,
            kind,
            baseUrl: data.get("baseUrl"),
          }));
      await saved();
      await closeModal(dialog);
      close();
    }, "");
  };

  return (
    <Modal
      action={
        <Button
          aria-disabled={action.busy || undefined}
          form={id}
          type="submit"
        >
          Сохранить подключение
        </Button>
      }
      busy={action.busy}
      close={close}
      title={profile ? `Настройки «${profile.name}»` : "Новое подключение"}
    >
      <form
        aria-busy={action.busy}
        className="connector-form"
        id={id}
        onSubmit={save}
      >
        <Field
          label="Название площадки"
          name="name"
          defaultValue={profile?.name}
          maxLength={160}
          required
        />
        {profile ? (
          <p className="keys-caption">
            {type?.label} · <code>{profile.baseUrl}</code>
          </p>
        ) : (
          <>
            <Select
              label="Тип коннектора"
              name="kind"
              value={kind}
              onChange={(event) => setKind(event.currentTarget.value)}
            >
              {kinds.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </Select>
            <Field
              label="HTTPS-адрес API"
              name="baseUrl"
              placeholder="https://provider.example/v1"
              type="url"
              maxLength={2048}
              required
            />
          </>
        )}
        <Select
          label="Режим учёта"
          name="accountingMode"
          defaultValue={profile?.accountingMode ?? "weighted"}
        >
          <option value="weighted">{accountingModeLabels.weighted}</option>
          <option value="manual">{accountingModeLabels.manual}</option>
          {type?.supportsBilling && (
            <option value="provider">{accountingModeLabels.provider}</option>
          )}
        </Select>
        <ConnectorOptionsFields profile={profile} />
        <Status error={action.error} />
      </form>
    </Modal>
  );
};
