import type { Delivery } from "@/api";

import { deliveryLabels } from "../model/labels";

export const DeliveryBadge = ({ status }: { status: Delivery }) => (
  <span className={`status-chip journal-delivery-${status}`}>
    {deliveryLabels[status]}
  </span>
);
