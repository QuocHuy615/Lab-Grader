import assert from "node:assert/strict";
import { once } from "node:events";
import { test } from "node:test";
import { createApp } from "../src/app.ts";

const commit = "0123456789abcdef0123456789abcdef01234567";

async function versionServer(t, buildCommit) {
  const server = createApp({
    labs: [],
    reviews: [],
    buildCommit,
    authenticate: () => {
      throw new Error("Version is a public endpoint");
    },
  }).listen(0, "127.0.0.1");
  t.after(() => {
    server.closeAllConnections();
    return new Promise((resolve) => server.close(resolve));
  });
  await once(server, "listening");
  return `http://127.0.0.1:${server.address().port}/version`;
}

test("GET and HEAD expose only the recorded commit without login or caching", async (t) => {
  const url = await versionServer(t, commit);
  const response = await fetch(url);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.deepEqual(await response.json(), { commit });

  const head = await fetch(url, { method: "HEAD" });
  assert.equal(head.status, 200);
  assert.equal(head.headers.get("cache-control"), "no-store");
  assert.equal(await head.text(), "");
});

test("missing or invalid build metadata does not advertise a deployed commit", async (t) => {
  for (const buildCommit of [undefined, "unverified value"]) {
    const url = await versionServer(t, buildCommit);
    const response = await fetch(url);
    assert.equal(response.status, 503);
    assert.equal(
      (await response.json()).type,
      "urn:leetkob:problem:service-unavailable",
    );
  }
});

test("the version endpoint rejects query strings and unsupported methods", async (t) => {
  const url = await versionServer(t, commit);
  assert.equal((await fetch(url + "?commit=override")).status, 400);
  const post = await fetch(url, { method: "POST" });
  assert.equal(post.status, 405);
  assert.equal(post.headers.get("allow"), "GET, HEAD");
});
