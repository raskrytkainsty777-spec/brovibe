import { usageQuery } from "@client/api";
import { useQuery } from "@tanstack/react-query";

import { QueryState } from "@/components/feedback";
import { digits, usd } from "@/lib/format";

import { Requests } from "./requests";

export const AccountBalance = () => {
  const usage = useQuery(usageQuery);
  const account = usage.data;
  const balance = usd(account?.balanceUsd ?? null).replace("$-", "−$");
  const spent = usd(account?.spendUsd ?? null);
  return (
    <>
      <QueryState query={usage} />
      {account && (
        <section aria-label="Финансовая сводка" className="wallet-summary">
          <dl>
            <div className="wallet-summary-balance">
              <dt>Текущий остаток</dt>
              <dd data-long={balance.length > 10 || undefined}>{balance}</dd>
            </div>
            <div className="wallet-summary-metric">
              <dt>Списано за всё время</dt>
              <dd data-long={spent.length > 10 || undefined}>{spent}</dd>
            </div>
            <div className="wallet-summary-metric">
              <dt>Запросов в ожидании суммы</dt>
              <dd>{digits.format(account.unpricedCount)}</dd>
            </div>
          </dl>
          {account.unpricedCount > 0 && (
            <p>
              Остаток обновится после подтверждения стоимости этих запросов.
            </p>
          )}
        </section>
      )}
      <Requests chargesOnly />
    </>
  );
};
