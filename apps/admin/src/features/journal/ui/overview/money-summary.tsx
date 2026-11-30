import { ArrowDownLeft, ArrowUpRight, Rows3, Scale } from "lucide-react";

import type { Source, Summary } from "@/api";
import { Card } from "@/components/ui/card";
import { digits, usd } from "@/lib/format";

import { moneyFields, moneyLabels, sourceLabels } from "../../model/labels";

const moneyIcons = { cost: ArrowDownLeft, price: ArrowUpRight, markup: Scale };

export const MoneySummary = ({ summary }: { summary: Summary }) => (
  <>
    <div className="metrics">
      <Card className="metric metric-count">
        <div className="journal-metric-heading">
          <Rows3 aria-hidden="true" />
          <h3>Запросы</h3>
        </div>
        <strong>{digits.format(summary.count)}</strong>
        <span
          className={summary.needsReview ? "journal-review-count" : undefined}
        >
          Требуют сверки <b>{digits.format(summary.needsReview)}</b>
        </span>
      </Card>
      {moneyFields.map((field) => {
        const Icon = moneyIcons[field];
        return (
          <Card key={field} className={`metric journal-metric-${field}`}>
            <div className="journal-metric-heading">
              <Icon aria-hidden="true" />
              <h3>{moneyLabels[field]}, USD</h3>
            </div>
            <strong>{usd(summary.known[field])}</strong>
            <span>
              По токенам <b>{usd(summary.calculated[field])}</b>
            </span>
          </Card>
        );
      })}
    </div>
    <dl className="journal-sources" aria-label="Источники расчёта">
      {Object.entries(sourceLabels).map(([source, label]) => (
        <div key={source} className={`journal-source journal-source-${source}`}>
          <dt>{label}</dt>
          <dd>{digits.format(summary.sources[source as Source])}</dd>
        </div>
      ))}
    </dl>
  </>
);
