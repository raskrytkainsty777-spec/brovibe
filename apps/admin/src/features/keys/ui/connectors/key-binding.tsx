import type { FormEvent } from "react";

import { api } from "@/api";
import type { ProviderConnector, UpstreamKey } from "@/api";
import { Status } from "@/components/feedback";
import { formData, Select } from "@/components/forms";
import { Button } from "@/components/ui/button";
import { useAction } from "@/lib/use-action";

export const ConnectorSelect = ({
  profiles,
  label = "Подключение",
  disabled,
}: {
  profiles: ProviderConnector[];
  label?: string;
  disabled?: boolean;
}) => (
  <Select
    label={label}
    name="connectorId"
    defaultValue=""
    disabled={disabled}
    required
  >
    <option value="" disabled>
      Выберите площадку
    </option>
    {profiles.map(({ id, name }) => (
      <option key={id} value={id}>
        {name}
      </option>
    ))}
  </Select>
);

export const LegacyBinding = ({
  credential,
  profiles,
  refresh,
}: {
  credential: UpstreamKey;
  profiles: ProviderConnector[];
  refresh: () => Promise<void>;
}) => {
  const action = useAction();
  const bind = (event: FormEvent<HTMLFormElement>) => {
    const data = formData(event);
    void action.run(async () => {
      await api(`/upstream-keys/${credential.id}/connector`, "PATCH", {
        connectorId: data.get("connectorId"),
      });
      await refresh();
    }, "");
  };
  return (
    <form aria-busy={action.busy} className="connector-form" onSubmit={bind}>
      <ConnectorSelect
        profiles={profiles}
        label={`Подключение для «${credential.name}»`}
        disabled={!profiles.length}
      />
      <p className="keys-caption">
        Выберите площадку, которой принадлежит этот ключ.
      </p>
      <Button
        aria-disabled={action.busy || undefined}
        disabled={!profiles.length}
        size="sm"
        type="submit"
        variant="outline"
      >
        Привязать ключ
      </Button>
      <Status error={action.error} />
    </form>
  );
};
