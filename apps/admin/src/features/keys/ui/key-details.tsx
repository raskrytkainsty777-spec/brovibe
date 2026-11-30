import { KeyRound } from "lucide-react";

import { dateLabel } from "@/lib/format";

export const KeyIdentity = ({ name, mask }: { name: string; mask: string }) => (
  <div className="keys-identity">
    <span aria-hidden="true" className="keys-icon">
      <KeyRound />
    </span>
    <div>
      <h3>{name}</h3>
      <code>{mask}</code>
    </div>
  </div>
);

export const EmptyKeys = ({
  title,
  description,
}: {
  title: string;
  description: string;
}) => (
  <div className="keys-empty">
    <span aria-hidden="true" className="keys-icon">
      <KeyRound />
    </span>
    <h3>{title}</h3>
    <p className="keys-caption">{description}</p>
  </div>
);

export const DateValue = ({ value }: { value: string }) => (
  <time dateTime={value}>{dateLabel(value)} UTC</time>
);

export const focusNext = (
  target: HTMLElement | null,
  fallback?: HTMLElement | null
) => {
  // Wait for the dialog and list changes to commit before restoring focus.
  requestAnimationFrame(() => {
    (target?.isConnected ? target : fallback)?.focus();
  });
};
