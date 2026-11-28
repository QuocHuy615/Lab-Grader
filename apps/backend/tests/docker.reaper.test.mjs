import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { reapExpiredContainers } from "../src/judge/docker.reaper.ts";
const scope = "a".repeat(64),
  id = "b".repeat(64);
const result = (text = "", exitCode = 0) => ({
  exitCode,
  stdout: Buffer.from(text),
  stderr: Buffer.alloc(0),
});
function fixture(patch = {}, keep = false) {
  let present = true;
  const calls = [];
  const data = {
    name: `/leetkob-sandbox-${randomUUID()}`,
    owner: randomUUID(),
    scope,
    expires: "1000",
    ...patch,
  };
  const cli = async (args) => {
    calls.push(args);
    if (args[1] === "inspect") return result(JSON.stringify(data));
    if (args[1] === "rm") {
      if (!keep) present = false;
      return result();
    }
    return result(present ? id + "\n" : "");
  };
  return { cli, calls };
}
test("fresh reaper removes expired scoped containers by full ID and verifies absence", async () => {
  const h = fixture();
  assert.equal(await reapExpiredContainers(h.cli, scope, 1000), 1);
  assert.ok(h.calls.some((a) => a[1] === "rm" && a.at(-1) === id));
});
for (const patch of [
  { expires: "1001" },
  { scope: "c".repeat(64) },
  { owner: "foreign" },
  { name: "/postgres" },
])
  test(`reaper preserves active/unrelated container ${Object.keys(patch)}`, async () => {
    const h = fixture(patch);
    assert.equal(await reapExpiredContainers(h.cli, scope, 1000), 0);
    assert.ok(!h.calls.some((a) => a[1] === "rm"));
  });
test("reaper refuses malformed expiry instead of deleting an ambiguous container", async () => {
  const h = fixture({ expires: "NaN" });
  await assert.rejects(reapExpiredContainers(h.cli, scope, 1000), /expiry/);
});
test("reaper does not claim success if removal did not remove the container", async () => {
  const h = fixture({}, true);
  await assert.rejects(reapExpiredContainers(h.cli, scope, 1000), /removal/);
});
test("reaper fails on an unavailable daemon", async () => {
  await assert.rejects(
    reapExpiredContainers(async () => result("", 1), scope),
    /listing/,
  );
});
test("invalid scope never reaches the Docker CLI", async () => {
  await assert.rejects(
    reapExpiredContainers(() => assert.fail(), "any"),
    RangeError,
  );
});
