import type { BillingConnection } from "../accounting/reconciliation";
import type { ConnectorName } from "../connectors";
import type { Connector, ConnectorOptions } from "../connectors/contracts";
import type { DecryptCredential } from "../db/credentials";

export interface GatewayOptions {
  connect: (kind: ConnectorName, options: ConnectorOptions) => Connector;
  decryptCredential: DecryptCredential;
  settleCharge?: (connection: BillingConnection) => Promise<void>;
}
