import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import type { FormEvent, ReactNode, Ref } from "react";

import { api, ApiError, modelsQuery } from "@/api";
import type { Model, Tariff } from "@/api";
import { QueryState, Status } from "@/components/feedback";
import { Field, formData } from "@/components/forms";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { dateLabel, decimal, usd } from "@/lib/format";
import { useAction } from "@/lib/use-action";

const Section = ({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) => (
  <Card className="panel">
    <header className="panel-head">
      <h2>{title}</h2>
    </header>
    {children}
  </Card>
);

const TariffFields = ({
  tariff,
  rateRef,
}: {
  tariff: Tariff | null;
  rateRef: Ref<HTMLInputElement>;
}) => (
  <>
    <div className="models-tariff-fields">
      <Field
        label="Ставка за 1 млн взвеш. ед., USD"
        name="rate"
        defaultValue={tariff ? decimal(tariff.rate) : undefined}
        inputMode="decimal"
        pattern={String.raw`(?:0|[1-9]\d{0,17})(?:[.,]\d{1,12})?`}
        ref={rateRef}
        required
      />
      <Field
        label="Вес модели"
        name="weight"
        defaultValue={tariff ? decimal(tariff.weight) : undefined}
        inputMode="decimal"
        pattern={String.raw`(?:0|[1-9]\d{0,17})(?:[.,]\d{1,12})?`}
        required
      />
      <Field
        label="Наценка, %"
        name="markup"
        defaultValue={tariff ? tariff.markupBps / 100 : 0}
        inputMode="decimal"
        pattern={String.raw`\d+(?:[.,]\d{1,2})?`}
        required
      />
    </div>
    <Field
      label="Основание тарифа"
      name="evidence"
      defaultValue={tariff?.evidence}
      maxLength={2000}
      placeholder="Прайс поставщика от 28.11.2026"
      required
    />
  </>
);

const TariffValues = ({ tariff }: { tariff: Tariff }) => (
  <dl className="models-values">
    <div>
      <dt>Ставка за 1 млн ед.</dt>
      <dd>{usd(tariff.rate)}</dd>
    </div>
    <div>
      <dt>Вес</dt>
      <dd>{decimal(tariff.weight)}</dd>
    </div>
    <div>
      <dt>Наценка</dt>
      <dd>{tariff.markupBps / 100}%</dd>
    </div>
  </dl>
);

export const TariffEditor = ({ model }: { model: Model }) => {
  const queryClient = useQueryClient();
  const pricing = useAction();
  const rate = useRef<HTMLInputElement>(null);
  const reload = useRef<HTMLButtonElement>(null);
  const [conflict, setConflict] = useState(false);
  // Keep the version being edited even when a background refetch updates the current tariff.
  const [draftBase, setDraftBase] = useState(model.tariff);
  const route = `/models/${model.id}`;
  const tariffsKey = ["tariffs", model.id];
  const history = useQuery({
    queryKey: tariffsKey,
    queryFn: ({ signal }) =>
      api<Tariff[]>(`${route}/tariffs`, "GET", undefined, signal),
  });

  const refreshTariffs = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: modelsQuery.queryKey }),
      queryClient.invalidateQueries({ queryKey: tariffsKey }),
    ]);
  };

  const saveTariff = (event: FormEvent<HTMLFormElement>) => {
    const data = formData(event);
    setConflict(false);
    void pricing.run(async () => {
      try {
        const saved = await api<Tariff>(`${route}/tariffs`, "POST", {
          version: draftBase?.version ?? 0,
          rate: String(data.get("rate")).replace(",", "."),
          weight: String(data.get("weight")).replace(",", "."),
          markupBps: Math.round(
            Number(String(data.get("markup")).replace(",", ".")) * 100
          ),
          evidence: data.get("evidence"),
        });
        setDraftBase(saved);
        await refreshTariffs();
        requestAnimationFrame(() => rate.current?.focus());
      } catch (error) {
        if (error instanceof ApiError && error.status === 409) {
          setConflict(true);
          requestAnimationFrame(() => reload.current?.focus());
        }
        throw error;
      }
    }, "Новая версия тарифа сохранена.");
  };

  const loadLatest = () => {
    void pricing.run(async () => {
      const tariffs = await api<Tariff[]>(`${route}/tariffs`);
      // The tariff endpoint returns newest versions first.
      setDraftBase(tariffs[0] ?? null);
      setConflict(false);
      await refreshTariffs();
      requestAnimationFrame(() => rate.current?.focus());
    }, "Загружена актуальная версия.");
  };

  return (
    <>
      <Section title="Закупочный тариф">
        {model.tariff ? (
          <div className="models-current">
            <p className="models-current-label">
              Действует версия №{model.tariff.version}
            </p>
            <TariffValues tariff={model.tariff} />
          </div>
        ) : (
          <p className="hint">Тариф ещё не задан.</p>
        )}
        <form
          key={draftBase?.version ?? 0}
          className="form-stack models-tariff-form"
          onSubmit={saveTariff}
        >
          <div>
            <h3>{draftBase ? "Новая версия тарифа" : "Первый тариф"}</h3>
            <p className="hint">
              Новый тариф применяется к следующим запросам.
            </p>
          </div>
          <TariffFields tariff={draftBase} rateRef={rate} />
          <div className="models-form-actions">
            <div className="row-actions">
              <Button disabled={pricing.busy || conflict} type="submit">
                {pricing.busy ? "Сохранение…" : "Сохранить тариф"}
              </Button>
              {conflict && (
                <Button
                  disabled={pricing.busy}
                  ref={reload}
                  variant="outline"
                  type="button"
                  onClick={loadLatest}
                >
                  Загрузить актуальную версию
                </Button>
              )}
            </div>
          </div>
        </form>
        <div className="models-feedback">
          <Status message={pricing.message} error={pricing.error} />
        </div>
      </Section>

      <Section title="История тарифов">
        <QueryState query={history} />
        {history.data?.length === 0 && (
          <p className="empty">Версии появятся после сохранения тарифа.</p>
        )}
        {!!history.data?.length && (
          <ol className="models-history">
            {history.data.map((tariff) => (
              <li key={tariff.id}>
                <header className="models-history-heading">
                  <strong>Версия №{tariff.version}</strong>
                  <time dateTime={tariff.createdAt}>
                    {dateLabel(tariff.createdAt)} UTC
                  </time>
                </header>
                <TariffValues tariff={tariff} />
                <dl className="models-evidence">
                  <dt>Основание</dt>
                  <dd>{tariff.evidence}</dd>
                </dl>
              </li>
            ))}
          </ol>
        )}
      </Section>
    </>
  );
};
