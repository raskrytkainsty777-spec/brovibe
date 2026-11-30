import type { Accounting, Amounts, Delivery, Source } from "@/api";

export const deliveryLabels: Record<Delivery, string> = {
  cancelled: "Отменён",
  completed: "Завершён",
  failed: "Ошибка",
  in_progress: "Выполняется",
  interrupted: "Прерван",
};
export const accountingLabels: Record<Accounting, string> = {
  known: "Учтено",
  needs_review: "Требует сверки",
  pending: "Ожидает данных",
};
export const sourceLabels: Record<Source, string> = {
  calculated: "По токенам",
  manual: "Ручная сверка",
  reported: "Подтверждено поставщиком",
  unknown: "Нет данных",
};
export const moneyLabels: Record<keyof Amounts, string> = {
  cost: "Закупка",
  price: "Цена клиенту",
  markup: "Наценка",
};

export const moneyFields = ["cost", "price", "markup"] as const;
