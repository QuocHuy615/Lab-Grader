import assert from "node:assert/strict";
import { test } from "node:test";
import { safeTransportCode } from "../src/checker/provider.diagnostics.ts";
import { createEvalProvider } from "../src/checker/eval.provider.ts";

const options = {
  provider: "ckey",
  key: "synthetic-key",
  model: "synthetic-owner/gemini-test",
};
const input = {
  statement: "Echo",
  constraint: { constraintId: "S", text: "Use recursion." },
  code: [],
};

test("transport diagnostics accept only known codes from a bounded cause chain", () => {
  for (const code of [
    "UND_ERR_CONNECT_TIMEOUT",
    "ENOTFOUND",
    "ECONNRESET",
    "CERT_HAS_EXPIRED",
  ])
    assert.equal(
      safeTransportCode(new TypeError("private message", { cause: { code } })),
      code,
    );
  for (const error of [
    null,
    "private message",
    { code: "synthetic-key" },
    { cause: { message: "private URL" } },
  ])
    assert.equal(safeTransportCode(error), "OTHER_TRANSPORT_ERROR");
  const cyclic = {};
  cyclic.cause = cyclic;
  assert.equal(safeTransportCode(cyclic), "OTHER_TRANSPORT_ERROR");
});

test("checker records connection timeout codes without secrets, body, URL or raw error messages", async () => {
  const live = createEvalProvider({
    ...options,
    fetch: async () => {
      throw new TypeError("synthetic-key private URL", {
        cause: { code: "UND_ERR_CONNECT_TIMEOUT", address: "private address" },
      });
    },
  });
  await assert.rejects(
    live.provider(input, new AbortController().signal),
    /CKEY response failed/,
  );
  assert.deepEqual(live.diagnostics(), [
    { request: 1, httpStatus: null, transportCode: "UND_ERR_CONNECT_TIMEOUT" },
  ]);
  assert.equal(live.blockedStatus(), undefined);
  assert.equal(live.canCall(), true);
});

test("HTTP rejection and malformed HTTP-200 response are distinguishable from transport failure", async () => {
  const responses = [
    new Response("private body", { status: 503 }),
    new Response("not JSON", { status: 200 }),
    new Response("private body", { status: 429 }),
  ];
  const live = createEvalProvider({
    ...options,
    fetch: async () => responses.shift(),
  });
  for (let i = 0; i < 3; i++)
    await assert.rejects(live.provider(input, new AbortController().signal));
  assert.deepEqual(
    live.diagnostics(),
    [503, 200, 429].map((httpStatus, i) => ({
      request: i + 1,
      httpStatus,
      transportCode: null,
    })),
  );
  assert.equal(live.blockedStatus(), 429);
  const snapshot = live.diagnostics();
  snapshot[0].httpStatus = 999;
  assert.equal(live.diagnostics()[0].httpStatus, 503);
});

test("unknown transport codes are never copied verbatim into diagnostics", async () => {
  const live = createEvalProvider({
    ...options,
    fetch: async () => {
      throw { code: "synthetic-key", message: "private message" };
    },
  });
  await assert.rejects(live.provider(input, new AbortController().signal));
  assert.deepEqual(live.diagnostics(), [
    { request: 1, httpStatus: null, transportCode: "OTHER_TRANSPORT_ERROR" },
  ]);
});

test("request cancellation does not create a false transport diagnostic", async () => {
  const stop = new AbortController();
  const live = createEvalProvider({
    ...options,
    fetch: async () => {
      stop.abort();
      throw stop.signal.reason;
    },
  });
  await assert.rejects(live.provider(input, stop.signal), {
    name: "AbortError",
  });
  assert.deepEqual(live.diagnostics(), []);
});
