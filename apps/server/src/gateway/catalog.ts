import { UpstreamFailure } from "../connectors/failure";
import type { Database } from "../db";
import { syncCatalogAndReadPublishedModels } from "../db/catalog";
import { findActiveCredential } from "../db/credentials";
import { noUpstream, requestOutcome, transportError } from "./errors";
import type { GatewayOptions } from "./options";

type ActiveConnection = NonNullable<
  Awaited<ReturnType<typeof findActiveCredential>>
>;

const readProviderCatalog = async (
  config: GatewayOptions,
  { credential, provider }: ActiveConnection,
  client: AbortSignal,
  shutdown?: AbortSignal
) => {
  const signal = shutdown ? AbortSignal.any([shutdown, client]) : client;
  try {
    return await config
      .connect(provider.kind, provider)
      .listModels(config.decryptCredential(credential), signal);
  } catch (error) {
    return requestOutcome(transportError(error), client, shutdown).error;
  }
};

export const listModels = async (
  db: Database,
  config: GatewayOptions,
  client: AbortSignal,
  shutdown?: AbortSignal
) => {
  const active = await findActiveCredential(db);
  if (!active) {
    return noUpstream();
  }

  const catalog = await readProviderCatalog(config, active, client, shutdown);
  if (catalog instanceof UpstreamFailure) {
    return catalog;
  }

  const rows = await syncCatalogAndReadPublishedModels(
    db,
    active.credential,
    active.provider.version,
    catalog.map(({ id }) => id)
  );
  const published = new Set(rows.map(({ id }) => id));
  return catalog.filter(({ id }) => published.has(id));
};
