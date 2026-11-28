import assert from "node:assert/strict";
import { test } from "node:test";
import { modelConfig } from "../src/checker/model.config.ts";

const live = {
  MODEL_OFF: "0",
  MODEL_PROVIDER: "ckey",
  CKEY_API_KEY: "synthetic-ckey-key",
  CKEY_MODEL: "synthetic-owner/gemini-test",
};

test("provider selection defaults to direct Gemini and CKEY is explicit", () => {
  assert.equal(modelConfig({}).provider, "gemini");
  const config = modelConfig({
    ...live,
    GEMINI_API_KEY: "different-synthetic-key",
    GEMINI_MODEL: "gemini-other",
  });
  assert.equal(config.provider, "ckey");
  assert.equal(config.key, live.CKEY_API_KEY);
  assert.equal(config.model, live.CKEY_MODEL);
  assert.equal(config.off, false);
  assert.equal(modelConfig({ MODEL_PROVIDER: "ckey" }).off, true);
});

test("CKEY credentials never silently fall back to Google credentials", () => {
  assert.throws(
    () =>
      modelConfig({
        MODEL_OFF: "0",
        MODEL_PROVIDER: "ckey",
        GEMINI_API_KEY: "synthetic-google-key",
        GEMINI_MODEL: "gemini-test",
      }),
    /CKEY key and owner\/model ID/,
  );
  assert.throws(
    () => modelConfig({ ...live, MODEL_PROVIDER: "unknown" }),
    /MODEL_PROVIDER/,
  );
});

for (const model of [
  "gemini-test",
  "../gemini-test",
  "owner/../gemini-test",
  "https://invalid.test/model",
  "owner/model?key=x",
  "owner/model\n",
  "x".repeat(101) + "/model",
])
  test(`CKEY rejects unsafe or incomplete model IDs: ${JSON.stringify(model)}`, () => {
    assert.throws(
      () => modelConfig({ ...live, CKEY_MODEL: model }),
      /CKEY key and owner\/model ID/,
    );
  });

for (const key of ["", "synthetic key", "synthetic\r\nkey", "x".repeat(513)])
  test("CKEY rejects invalid header credentials without echoing them", () => {
    assert.throws(
      () => modelConfig({ ...live, CKEY_API_KEY: key }),
      (error) => {
        assert.equal(
          error.message,
          "CKEY key and owner/model ID are required in live mode.",
        );
        return true;
      },
    );
  });
