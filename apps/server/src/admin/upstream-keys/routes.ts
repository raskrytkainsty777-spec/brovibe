import { randomUUID } from "node:crypto";

import { and, desc, eq, exists, isNull, sql } from "drizzle-orm";
import type { Hono } from "hono";

import type { Config } from "../../config";
import { createConnector } from "../../connectors";
import { UpstreamFailure } from "../../connectors/failure";
import type { Database } from "../../db";
import { catalogValue, routingLock } from "../../db/routing";
import type { AppEnv } from "../../runtime/bindings";
import { providerConnectors, upstreamCredentials } from "../../schema";
import {
  adminError,
  validateBody,
  requireRow,
  validateId,
} from "../shared/http";
import { bindConnectorSchema, createUpstreamKeySchema } from "./validator";

const upstreamColumns = {
  id: upstreamCredentials.id,
  connectorId: upstreamCredentials.connectorId,
  name: upstreamCredentials.name,
  mask: upstreamCredentials.mask,
  state: upstreamCredentials.state,
  testResult: upstreamCredentials.testResult,
  testedAt: upstreamCredentials.testedAt,
  catalog: upstreamCredentials.catalog,
  createdAt: upstreamCredentials.createdAt,
};
const disabledCredential = {
  state: "disabled" as const,
  testResult: sql`nullif(${upstreamCredentials.testResult}, 'checking')`,
};
const findConnector = async (db: Pick<Database, "select">, id: string) => {
  const [connector] = await db
    .select()
    .from(providerConnectors)
    .where(eq(providerConnectors.id, id));
  return requireRow(connector);
};

export const registerUpstreamKeys = (app: Hono<AppEnv>, config: Config) => {
  app.get("/upstream-keys", async (context) =>
    context.json(
      await context.env.db
        .select(upstreamColumns)
        .from(upstreamCredentials)
        .orderBy(desc(upstreamCredentials.createdAt))
    )
  );
  app.post(
    "/upstream-keys",
    validateBody(createUpstreamKeySchema),
    async (context) => {
      const { db } = context.env;
      const { name, secret, connectorId } = context.req.valid("json");
      await findConnector(db, connectorId);
      const id = randomUUID();
      const mask = secret.length > 8 ? `••••${secret.slice(-4)}` : "••••";
      const [key] = await db
        .insert(upstreamCredentials)
        .values({
          id,
          name,
          mask,
          connectorId,
          ...config.encryptCredential(id, secret),
        })
        .returning(upstreamColumns);
      return context.json(requireRow(key), 201);
    }
  );
  app.patch(
    "/upstream-keys/:id/connector",
    validateId,
    validateBody(bindConnectorSchema),
    async (context) => {
      const { db } = context.env;
      const { id } = context.req.valid("param");
      const { connectorId } = context.req.valid("json");
      await findConnector(db, connectorId);
      const [key] = await db
        .update(upstreamCredentials)
        .set({
          connectorId,
          state: "draft",
          catalog: catalogValue([]),
          testedAt: null,
          testResult: null,
        })
        .where(
          and(
            eq(upstreamCredentials.id, id),
            isNull(upstreamCredentials.connectorId)
          )
        )
        .returning(upstreamColumns);
      if (!key) {
        adminError(409, "conflict", "Этот ключ нельзя привязать повторно.");
      }
      return context.json(key);
    }
  );
  app.post("/upstream-keys/:id/test", validateId, async (context) => {
    const { db } = context.env;
    const { id } = context.req.valid("param");
    const key = await db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(upstreamCredentials)
        .where(eq(upstreamCredentials.id, id))
        .for("update");
      const row = requireRow(existing);
      if (!row.connectorId) {
        adminError(
          409,
          "connector_required",
          "Сначала привяжите ключ к подключению."
        );
      }
      const provider = await findConnector(tx, row.connectorId);
      // The timestamp also guards against a stale result after a concurrent re-test.
      const testedAt = new Date(
        Math.max(Date.now(), (row.testedAt?.getTime() ?? 0) + 1)
      );
      const state = row.state === "active" ? "active" : "draft";
      await tx
        .update(upstreamCredentials)
        .set({
          testedAt,
          testResult: "checking",
          state,
          ...(state === "draft" ? { catalog: catalogValue([]) } : {}),
        })
        .where(eq(upstreamCredentials.id, id));
      return { row, provider, wasActive: row.state === "active", testedAt };
    });
    let testResult = "ok";
    let catalog: string[] | undefined;
    try {
      const data = await createConnector(
        key.provider.kind,
        key.provider
      ).listModels(config.decryptCredential(key.row), context.req.raw.signal);
      catalog = [...new Set(data.map(({ id: modelId }) => modelId))];
    } catch (error) {
      testResult =
        error instanceof UpstreamFailure ? error.code : "upstream_unavailable";
    }
    const state = catalog ? "tested" : "draft";
    const [updated] = await db
      .update(upstreamCredentials)
      .set({
        catalog: catalog && catalogValue(catalog),
        testResult,
        state: key.wasActive ? "active" : state,
      })
      .where(
        and(
          eq(upstreamCredentials.id, id),
          eq(upstreamCredentials.testedAt, key.testedAt),
          exists(
            db
              .select({ id: providerConnectors.id })
              .from(providerConnectors)
              .where(
                and(
                  eq(providerConnectors.id, key.provider.id),
                  eq(providerConnectors.version, key.provider.version)
                )
              )
          ),

          eq(upstreamCredentials.state, key.wasActive ? "active" : "draft")
        )
      )
      .returning(upstreamColumns);
    if (!updated) {
      adminError(
        409,
        "conflict",
        "Состояние подключения изменилось. Обновите список."
      );
    }
    return context.json(updated);
  });
  app.post("/upstream-keys/:id/activate", validateId, async (context) => {
    const { db } = context.env;
    const { id } = context.req.valid("param");
    const key = await db.transaction(async (tx) => {
      await tx.execute(routingLock);
      const [candidate] = await tx
        .select(upstreamColumns)
        .from(upstreamCredentials)
        .where(eq(upstreamCredentials.id, id))
        .for("update");
      const row = requireRow(candidate);
      if (!row.connectorId) {
        adminError(
          409,
          "connector_required",
          "Сначала привяжите ключ к подключению."
        );
      }
      if (row.state === "active") {
        return row;
      }
      if (row.state !== "tested" || row.testResult !== "ok") {
        adminError(
          409,
          "upstream_not_tested",
          "Сначала успешно проверьте этот ключ."
        );
      }
      await tx
        .update(upstreamCredentials)
        .set(disabledCredential)
        .where(eq(upstreamCredentials.state, "active"));
      const [active] = await tx
        .update(upstreamCredentials)
        .set({ state: "active" })
        .where(eq(upstreamCredentials.id, id))
        .returning(upstreamColumns);
      return requireRow(active);
    });
    return context.json(key);
  });
  app.post("/upstream-keys/:id/disable", validateId, async (context) => {
    const { db } = context.env;
    const { id } = context.req.valid("param");
    const key = await db.transaction(async (tx) => {
      await tx.execute(routingLock);
      const [row] = await tx
        .update(upstreamCredentials)
        .set(disabledCredential)
        .where(eq(upstreamCredentials.id, id))
        .returning(upstreamColumns);
      return requireRow(row);
    });
    return context.json(key);
  });
};
