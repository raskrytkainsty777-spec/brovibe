import { usageQuery } from "@client/api";
import { Icon } from "@client/components/icon";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { QueryState } from "@/components/feedback";
import { digits, usd } from "@/lib/format";

import { Requests } from "./requests";

const amounts = ["500", "1000", "3000", "10000"];
const nonDigits = /\D/gu;
const methods = [
  {
    id: "card",
    label: "Банковская карта",
    description: "Visa, Mastercard, МИР",
  },
  {
    id: "sbp",
    label: "СБП",
    description: "По QR-коду из приложения банка",
  },
  {
    id: "invoice",
    label: "Счёт для юрлица или ИП",
    description: "С договором и закрывающими документами",
  },
];

const rubles = (value: string) =>
  digits.format(BigInt(value)).replaceAll("\u00A0", " ");

export const AccountBalance = () => {
  const usage = useQuery(usageQuery);
  const [amount, setAmount] = useState("1000");
  const [method, setMethod] = useState("card");
  const account = usage.data;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <div className="grid--auto-320 grid">
        <section
          className="card"
          style={{ display: "flex", flexDirection: "column", gap: 18 }}
        >
          <div>
            <div className="muted" style={{ fontSize: 13 }}>
              Текущий баланс
            </div>
            <div className="big-num">
              {usd(account?.balanceUsd ?? null).replace("$-", "−$")}
            </div>
            {account && (
              <div className="muted" style={{ fontSize: 13 }}>
                Списано за всё время · {usd(account.spendUsd)}
              </div>
            )}
            {account && account.unpricedCount > 0 && (
              <div className="muted" style={{ fontSize: 13 }}>
                Запросов в ожидании суммы ·{" "}
                {digits.format(account.unpricedCount)}
              </div>
            )}
            <QueryState query={usage} />
          </div>
          <div className="field">
            <label htmlFor="topup-amount">Сумма пополнения</label>
            <div className="amount-input">
              <input
                aria-describedby="topup-currency"
                autoComplete="off"
                id="topup-amount"
                inputMode="numeric"
                maxLength={19}
                onChange={(event) =>
                  setAmount(
                    BigInt(
                      event.currentTarget.value.replaceAll(nonDigits, "")
                    ).toString()
                  )
                }
                value={amount === "0" ? "" : rubles(amount)}
              />
              <span id="topup-currency">₽</span>
            </div>
            <div className="chips">
              {amounts.map((preset) => (
                <button
                  aria-pressed={preset === amount}
                  className="chip"
                  key={preset}
                  onClick={() => setAmount(preset)}
                  type="button"
                >
                  {rubles(preset)} ₽
                </button>
              ))}
            </div>
            <span className="muted" id="topup-status" style={{ fontSize: 12 }}>
              Пополнение пока недоступно
            </span>
          </div>
        </section>
        <section
          className="card"
          style={{ display: "flex", flexDirection: "column", gap: 12 }}
        >
          <div
            className="label"
            id="payment-method"
            style={{ fontSize: 13, fontWeight: 600 }}
          >
            Способ оплаты
          </div>
          <fieldset aria-labelledby="payment-method" className="methods">
            {methods.map(({ id, label, description }) => (
              <label className="method" key={id}>
                <input
                  checked={method === id}
                  className="sr-only"
                  name="payment-method"
                  onChange={() => setMethod(id)}
                  type="radio"
                  value={id}
                />
                <span aria-hidden="true" className="radio" />
                <span>
                  <b>{label}</b>
                  <small>{description}</small>
                </span>
              </label>
            ))}
          </fieldset>
          {method === "invoice" && (
            <div className="field">
              <label htmlFor="billing-org">Организация</label>
              <select className="input" disabled id="billing-org">
                <option>Нет организаций</option>
              </select>
            </div>
          )}
          <button
            aria-describedby="topup-status"
            className="btn btn--primary btn--lg"
            disabled
            style={{ cursor: "not-allowed", marginTop: "auto" }}
            type="button"
          >
            {method === "invoice" ? "Выставить счёт на" : "Оплатить"}{" "}
            {rubles(amount)} ₽
          </button>
        </section>
      </div>
      <section
        className="card"
        style={{
          alignItems: "center",
          display: "flex",
          flexWrap: "wrap",
          gap: 14,
          padding: "18px 20px",
        }}
      >
        <span style={{ color: "var(--accent-text)", lineHeight: 0 }}>
          <Icon name="bell" size={20} />
        </span>
        <span style={{ flex: "1 1 260px", fontSize: 14 }}>
          Уведомления о низком балансе в Telegram и на почту пока недоступны
        </span>
        <button
          aria-checked={false}
          aria-label="Уведомление о низком балансе пока недоступно"
          className="switch"
          disabled
          role="switch"
          style={{ cursor: "not-allowed" }}
          type="button"
        />
      </section>
      <Requests chargesOnly />
    </div>
  );
};
