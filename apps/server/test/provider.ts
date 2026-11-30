import { serve } from "bun";

const model = "fixture/chat";
const usage = {
  prompt_tokens: 8000,
  completion_tokens: 2000,
  total_tokens: 10_000,
};
const idHeader = "x-fixture-request-id";
const unitsHeader = "x-fixture-weighted-units";
const scenarioName = /^[a-z0-9-]{1,64}$/u;
const encoder = new TextEncoder();
const observations: {
  path: string;
  authorization: string | null;
  cookie: string | null;
  extraKey: string | null;
  scenario: string;
}[] = [];
const paused = new Set<() => void>();

const success = (scenario: string) =>
  Response.json(
    {
      id: "chatcmpl-fixture",
      object: "chat.completion",
      created: 1,
      model,
      choices: [
        {
          index: 0,
          message: { role: "assistant", content: "Привет" },
          finish_reason: "stop",
        },
      ],
      ...(scenario !== "unknown" && { usage }),
      balance: "internal-fixture-balance",
    },
    {
      headers: {
        [idHeader]: `fixture-${scenario}`,
        ...(scenario === "reported" && { [unitsHeader]: "40000" }),
      },
    }
  );

const event = (delta: object, finishReason: string | null = null) =>
  `data: ${JSON.stringify({
    id: "chatcmpl-fixture",
    object: "chat.completion.chunk",
    created: 1,
    model,
    choices: [{ index: 0, delta, finish_reason: finishReason }],
  })}\r\n\r\n`;

const stream = (scenario: string) => {
  if (scenario === "before") {
    return new Response(
      new ReadableStream({
        start(controller) {
          controller.close();
        },
      }),
      {
        headers: {
          "Content-Type": "text/event-stream",
          [idHeader]: "fixture-before",
        },
      }
    );
  }
  const first = encoder.encode(
    `: комментарий\r\n\r\n${event({
      role: "assistant",
      content: "я",
      tool_calls: [
        {
          index: 0,
          id: "call_fixture",
          type: "function",
          function: { name: "lookup", arguments: "{" },
        },
      ],
    })}`
  );
  const split =
    first.findIndex(
      (byte, index) => byte === 0xd1 && first[index + 1] === 0x8f
    ) + 1;
  const tail = `${event({ tool_calls: [{ index: 0, function: { arguments: "}" } }] }, "tool_calls")}data: ${JSON.stringify(
    {
      id: "chatcmpl-fixture",
      object: "chat.completion.chunk",
      created: 1,
      model,
      choices: [],
      usage,
    }
  )}\n\ndata: [DONE]\n\n`;
  let phase = 0;
  const waiting = Promise.withResolvers<undefined>();
  const releaseStream = () => waiting.resolve(undefined);
  if (
    ["pause", "cancel", "crash", "break"].includes(scenario) ||
    scenario.startsWith("parallel-")
  ) {
    paused.add(releaseStream);
  } else {
    releaseStream();
  }
  return new Response(
    new ReadableStream({
      cancel() {
        paused.delete(releaseStream);
        releaseStream();
      },
      async pull(controller) {
        phase += 1;
        if (phase === 1) {
          controller.enqueue(first.slice(0, split));
        } else if (phase === 2) {
          controller.enqueue(first.slice(split));
        } else {
          await waiting.promise;
          if (scenario !== "break") {
            controller.enqueue(encoder.encode(tail));
          }
          controller.close();
        }
      },
    }),
    {
      headers: {
        "Content-Type": "text/event-stream",
        [idHeader]: `fixture-${scenario}`,
        [unitsHeader]: "0",
      },
    }
  );
};

const simulatedError = (
  scenario: string,
  url: string,
  authorization: string | null
) => {
  if (scenario === "redirect") {
    return Response.redirect(new URL("/forbidden", url), 307);
  }
  if (scenario === "budget" || scenario === "rate" || scenario === "zero") {
    const code = {
      budget: "allowance_exhausted",
      rate: "upstream_rate_limited",
      zero: "invalid_request_error",
    }[scenario];
    return Response.json(
      { error: { code, message: `Скрытый баланс ${authorization}` } },
      {
        status: scenario === "zero" ? 400 : 429,
        headers: {
          [idHeader]: `fixture-${scenario}`,
          "Retry-After": "4",
          ...(scenario === "zero" && { [unitsHeader]: "0" }),
        },
      }
    );
  }
  return null;
};

const lateReceipt = Promise.withResolvers<undefined>();

const billingLog = async (request: Request) => {
  if (request.headers.get("authorization") !== "Bearer fixture-key-a6") {
    return Response.json({ success: false }, { status: 401 });
  }
  if (observations.some(({ scenario }) => scenario === "customer-late")) {
    await lateReceipt.promise;
  }
  const receipts = [
    { scenario: "customer-late", quota: 1000 },
    { scenario: "a6-settled", quota: 2400 },
    { scenario: "customer-settled", quota: 3789 },
  ];
  return Response.json({
    success: true,
    data: receipts
      .filter((receipt) =>
        observations.some(({ scenario }) => scenario === receipt.scenario)
      )
      .map(({ scenario, quota }) => ({
        request_id: `fixture-${scenario}`,
        model_name: model,
        quota,
        type: 2,
        other: JSON.stringify({
          billing_source: "wallet",
          settle_phase: "request_settled",
        }),
      })),
  });
};

const invalidProviderKey = (pathname: string, authorization: string | null) =>
  pathname.startsWith("/secondary/v1/")
    ? authorization !== "Bearer fixture-key-b"
    : authorization === "Bearer fixture-key-b" ||
      authorization === "Bearer fixture-invalid";

const fixtureControl = (pathname: string, request: Request) => {
  if (pathname === "/api/log/token") {
    return billingLog(request);
  }
  if (pathname === "/release-customer-receipt") {
    lateReceipt.resolve(undefined);
    return new Response(null, { status: 204 });
  }
  if (pathname === "/api/status") {
    return Response.json({
      success: true,
      data: { quota_per_unit: 1_000_000, quota_display_type: "USD" },
    });
  }
  if (pathname === "/observations") {
    return Response.json(observations);
  }
  if (pathname === "/release") {
    for (const resume of paused) {
      resume();
    }
    paused.clear();
    return new Response(null, { status: 204 });
  }
};

const certificate = Bun.env.FIXTURE_CERT;
const privateKey = Bun.env.FIXTURE_KEY;
if (!(certificate && privateKey)) {
  throw new Error(
    "Задайте FIXTURE_CERT и FIXTURE_KEY для локального HTTPS-стенда."
  );
}

serve({
  port: Number(Bun.env.FIXTURE_PORT ?? "3443"),
  hostname: Bun.env.FIXTURE_HOST ?? "127.0.0.1",
  idleTimeout: 0,
  tls: { cert: Bun.file(certificate), key: Bun.file(privateKey) },
  async fetch(request) {
    const { pathname } = new URL(request.url);
    const control = fixtureControl(pathname, request);
    if (control) {
      return control;
    }
    const endpoint = pathname.replace(/^\/(?:sandbox|secondary)\/v1/u, "");
    const authorization = request.headers.get("authorization");
    const body =
      request.method === "POST" && endpoint === "/chat/completions"
        ? ((await request.json()) as {
            stream?: boolean;
            stream_options?: { include_usage?: boolean };
            messages?: { content?: string }[];
          })
        : null;
    const content = body?.messages?.at(-1)?.content ?? "models";
    // Scenario names appear in HTTP headers. Ordinary prompts use the default response.
    const scenario = scenarioName.test(content) ? content : "chat";
    observations.push({
      path: pathname,
      authorization,
      scenario,
      cookie: request.headers.get("cookie"),
      extraKey: request.headers.get("x-api-key"),
    });
    if (invalidProviderKey(pathname, authorization)) {
      return Response.json(
        { error: { code: "invalid_api_key", message: "fixture-invalid" } },
        { status: 401 }
      );
    }
    if (endpoint === "/models") {
      return Response.json({
        object: "list",
        data: [
          ...(authorization === "Bearer fixture-key-b"
            ? []
            : [{ id: model, object: "model" }]),
          { id: "fixture/unpublished", object: "model" },
        ],
      });
    }
    if (endpoint !== "/chat/completions") {
      return new Response("Неизвестный маршрут", { status: 404 });
    }
    if (scenario === "customer-late" && !body?.stream_options?.include_usage) {
      return Response.json(
        { error: { message: "Expected upstream usage" } },
        { status: 400 }
      );
    }
    return (
      simulatedError(scenario, request.url, authorization) ??
      (body?.stream ? stream(scenario) : success(scenario))
    );
  },
});

process.stdout.write("Локальный HTTPS-поставщик запущен.\n");
