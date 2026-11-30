const dateTime = new Intl.DateTimeFormat("ru-RU", {
  dateStyle: "medium",
  timeStyle: "medium",
  timeZone: "UTC",
});

export const digits = new Intl.NumberFormat("ru-RU");

export const dateLabel = (value: string | null) =>
  value ? dateTime.format(new Date(value)) : "—";

export const decimal = (value: string) =>
  value.replace(/(?<fraction>\.\d*?[1-9])0+$|\.0+$/u, "$<fraction>");

export const usd = (value: string | null) =>
  value === null ? "—" : `$${decimal(value)}`;
