import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { test } from "node:test";
import {
  loadSessionCredential,
  saveSessionCredential,
  clearSessionCredential,
  restoreSession,
  sessionStorageKey,
} from "../../frontend/src/features/auth/session.persistence.ts";

function storage() {
  const values = new Map();
  return {
    getItem: (k) => values.get(k) ?? null,
    setItem: (k, v) => values.set(k, v),
    removeItem: (k) => values.delete(k),
  };
}
const credential = () => ({
  token: randomBytes(32).toString("base64url"),
  expiresAt: new Date(Date.now() + 3600000).toISOString(),
});
test("reload credential persists only token/expiry, never cached identity or password", () => {
  const s = storage(),
    saved = credential();
  saveSessionCredential(s, {
    ...saved,
    user: { role: "admin" },
    password: "must-not-store",
  });
  assert.deepEqual(JSON.parse(s.getItem(sessionStorageKey)), saved);
  assert.deepEqual(loadSessionCredential(s), saved);
  clearSessionCredential(s);
  assert.equal(loadSessionCredential(s), null);
});
test("expired and malformed stored sessions are removed", () => {
  for (const value of [
    "not json",
    "null",
    "[]",
    JSON.stringify({ token: "bad", expiresAt: "2099-01-01" }),
    JSON.stringify({
      ...credential(),
      expiresAt: new Date(Date.now() - 1000).toISOString(),
    }),
    JSON.stringify({ ...credential(), expiresAt: "invalid" }),
  ]) {
    const s = storage();
    s.setItem(sessionStorageKey, value);
    assert.equal(loadSessionCredential(s), null);
    assert.equal(s.getItem(sessionStorageKey), null);
  }
});
test("blocked browser storage preserves the memory-only fallback without throwing", () => {
  const blocked = {
    getItem() {
      throw Error("blocked");
    },
    setItem() {
      throw Error("blocked");
    },
    removeItem() {
      throw Error("blocked");
    },
  };
  assert.equal(loadSessionCredential(blocked), null);
  assert.doesNotThrow(() => saveSessionCredential(blocked, credential()));
  assert.doesNotThrow(() => clearSessionCredential(blocked));
});
test("failed persistence cannot leave a previous account credential behind", () => {
  const base = storage();
  saveSessionCredential(base, credential());
  const quotaLimited = {
    ...base,
    setItem() {
      throw Error("quota");
    },
  };
  saveSessionCredential(quotaLimited, credential());
  assert.equal(base.getItem(sessionStorageKey), null);
});
test("restore gets identity from server and does not extend original expiry", async () => {
  const saved = credential(),
    signal = new AbortController().signal;
  const user = {
    userId: "fresh",
    email: "fresh@example.test",
    role: "student",
    classIds: ["class-new"],
  };
  const result = await restoreSession(
    saved,
    async (token, receivedSignal) => {
      assert.equal(token, saved.token);
      assert.equal(receivedSignal, signal);
      return user;
    },
    signal,
  );
  assert.deepEqual(result, { ...saved, user });
});
test("cancelled restoration ignores a late successful response", async () => {
  const controller = new AbortController();
  let resolve;
  const result = restoreSession(
    credential(),
    () =>
      new Promise((r) => {
        resolve = r;
      }),
    controller.signal,
  );
  controller.abort();
  resolve({ role: "admin" });
  assert.equal(await result, null);
});
test("restore never accepts a session that expires while me is loading", async () => {
  const saved = {
    ...credential(),
    expiresAt: new Date(Date.now() + 25).toISOString(),
  };
  const result = await restoreSession(
    saved,
    async () => {
      await new Promise((r) => setTimeout(r, 40));
      return { role: "ta" };
    },
    new AbortController().signal,
  );
  assert.equal(result, null);
});
test("server rejection propagates so revoked sessions cannot restore", async () => {
  await assert.rejects(
    restoreSession(
      credential(),
      async () => {
        throw Error("revoked");
      },
      new AbortController().signal,
    ),
    /revoked/,
  );
});
