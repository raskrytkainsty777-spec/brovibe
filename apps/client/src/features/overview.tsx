import { requestsQuery, usageQuery } from "@client/api";
import { Icon } from "@client/components/icon";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";

import { QueryState } from "@/components/feedback";
import { usd } from "@/lib/format";

import { QuickSetup } from "./connect";
import { OverviewResources } from "./overview-resources";
import { modelSpend, SpendBars } from "./usage-chart";

import "./overview.css";

const actions = [
  {
    href: "#keys",
    icon: "keys",
    title: "Создать ключ",
    detail: "Один ключ на все модели",
  },
  {
    href: "#billing",
    icon: "billing",
    title: "Пополнить баланс",
    detail: "Карта, СБП, счёт",
  },
  {
    href: "#connect",
    icon: "connect",
    title: "Подключить инструмент",
    detail: "Или настроить свой сервис",
  },
  {
    href: "#usage",
    icon: "usage",
    title: "Статистика",
    detail: "Запросы и расход",
  },
] as const;

const BalanceCard = () => {
  const usage = useQuery(usageQuery);
  const recent = useInfiniteQuery(requestsQuery());
  const days = usage.data?.daily.slice(-14) ?? [];
  const hasRequests = days.some((day) => day.requestCount > 0);
  const max = Math.max(0, ...days.map((day) => Number(day.spendUsd)));
  const dayOne = days[0]?.date ?? "";
  const lastDay = days.at(-1)?.date ?? "";
  const rows = recent.data?.pages.flatMap((page) => page.items) ?? [];
  const models = modelSpend(
    rows.filter((row) => {
      const date = row.startedAt.slice(0, 10);
      return date >= dayOne && date <= lastDay;
    })
  ).slice(0, 3);
  return (
    <section className="card overview-balance">
      <div className="overview-balance-heading">
        <div>
          <div className="muted" style={{ fontSize: 13 }}>
            Баланс
          </div>
          <div className="big-num">{usd(usage.data?.balanceUsd ?? null)}</div>
        </div>
        <a className="btn btn--link" href="#usage" style={{ fontSize: 13 }}>
          Статистика →
        </a>
      </div>
      <QueryState query={usage} />
      {usage.data &&
        (hasRequests ? (
          <div className="overview-balance">
            <SpendBars days={days} height={96} max={max ? max * 1.15 : 1} />
            {!!models.length && (
              <div className="overview-model-split">
                {recent.hasNextPage && (
                  <small className="muted">По загруженным запросам</small>
                )}
                {models.map(([name, spend], index) => (
                  <div className="split" key={name}>
                    <i className={`c${index + 1}`} />
                    <span>{name}</span>
                    <b>{usd(spend.toFixed(spend.decimalPlaces()))}</b>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="empty overview-empty">
            <Icon name="usage" size={28} strokeWidth={1.6} />
            <b style={{ fontSize: 14 }}>
              Статистика появится после первых запросов
            </b>
            <span className="muted" style={{ fontSize: 13 }}>
              Здесь будет расход по дням и по моделям
            </span>
          </div>
        ))}
      <a
        className="btn btn--outline"
        href="#billing"
        style={{ alignSelf: "flex-start" }}
      >
        Пополнить баланс
      </a>
    </section>
  );
};

export const Overview = ({
  email,
  onCreateKey,
}: {
  email?: string;
  onCreateKey?: () => void;
}) => {
  const [showSecurity, setShowSecurity] = useState(true);
  const today = useMemo(
    () =>
      new Intl.DateTimeFormat("ru-RU", {
        day: "numeric",
        month: "long",
        weekday: "long",
      }).format(),
    []
  );
  return (
    <>
      <div className="greet">
        <small>{today[0].toLocaleUpperCase("ru-RU") + today.slice(1)}</small>
        <h2>Добро пожаловать</h2>
      </div>
      <div className="bonus">
        <div className="bonus__header">
          <Icon name="gift" size={40} style={{ color: "var(--accent-text)" }} />
          <div className="bonus__title">
            <b>500,00 ₽ бонус новым клиентам</b>
            <span className="muted">Выполните два простых задания</span>
          </div>
        </div>
        <div className="bonus__tasks">
          <div className="bonus__task">
            <div className="bonus__task-icon">
              <Icon name="keys" size={20} />
            </div>
            <div className="bonus__task-content">
              <b>+100,00 ₽ за подписку на канал</b>
              <span className="muted">Запустите бота BroVibe в Telegram и подпишитесь на канал.</span>
            </div>
            <a className="btn btn--primary btn--sm" href="https://t.me/brovibe_ru">
              Запустить бота
            </a>
          </div>
          <div className="bonus__task">
            <div className="bonus__task-icon">
              <Icon name="billing" size={20} />
            </div>
            <div className="bonus__task-content">
              <b>+400,00 ₽ при первом пополнении</b>
              <span className="muted">Пополните баланс на 500,00 ₽ или больше — бонус придёт вместе с оплатой.</span>
            </div>
            <a className="btn btn--primary btn--sm" href="#billing">
              Пополнить
            </a>
          </div>
        </div>
      </div>
      {showSecurity && (
        <div className="alert">
          <Icon
            name="shield"
            size={20}
            style={{ color: "var(--accent-text)" }}
          />
          <span>
            Сохраните API-ключ в надёжном месте. Полностью он показывается
            только при создании.
          </span>
          <a className="btn btn--link" href="#keys">
            API-ключи
          </a>
          <button
            aria-label="Скрыть"
            className="icon-btn"
            onClick={() => setShowSecurity(false)}
            style={{ height: 32, width: 32 }}
            type="button"
          >
            <Icon name="x" size={16} strokeWidth={2} />
          </button>
        </div>
      )}
      <div className="actions">
        {actions.map(({ detail, href, icon, title }) => (
          <a
            className="action"
            href={href}
            key={href}
            onClick={
              icon === "keys" && onCreateKey
                ? (event) => {
                    event.preventDefault();
                    onCreateKey();
                  }
                : undefined
            }
          >
            <span className="tile">
              <Icon name={icon} size={20} />
            </span>
            <b>{title}</b>
            <span>{detail}</span>
          </a>
        ))}
      </div>
      <div className="grid--auto-320 grid">
        <QuickSetup />
        <BalanceCard />
      </div>
      <OverviewResources email={email} />
    </>
  );
};
