import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import { after, before, test } from "node:test";
import { createApp } from "../src/app.ts";
import {
  createAuthService,
  sessionDurationMs,
  tokenHash,
} from "../src/modules/auth/auth.service.ts";
import {
  hashPassword,
  verifyPassword,
} from "../src/modules/auth/auth.password.ts";

// All credentials are generated per run; no usable password/token fixtures.
const password = randomBytes(24).toString("base64url");
let passwordHash;
before(async () => {
  passwordHash = await hashPassword(password);
});
const running = [];
after(async () => {
  for (const server of running)
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
      server.closeAllConnections();
    });
});

async function fixture() {
  let now = new Date("2026-11-23T02:00:00.000Z");
  const record = {
    userId: randomUUID(),
    email: "ta@example.test",
    passwordHash,
  };
  const user = {
    userId: record.userId,
    email: record.email,
    role: "ta",
    classIds: ["class-01"],
  };
  const sessions = new Map();
  const store = {
    async findUser(email) {
      return email === record.email ? record : undefined;
    },
    async saveSession(userId, expectedHash, hash, createdAt, expiresAt) {
      if (record.userId !== userId || record.passwordHash !== expectedHash)
        return false;
      sessions.set(hash, { createdAt, expiresAt, revoked: false });
      return true;
    },
    async resolveSession(hash, time) {
      const session = sessions.get(hash);
      return session && !session.revoked && session.expiresAt > time
        ? structuredClone(user)
        : undefined;
    },
    async revokeSession(hash) {
      const session = sessions.get(hash);
      if (session) session.revoked = true;
    },
  };
  const auth = createAuthService(store, () => now);
  const server = createApp({
    labs: [],
    reviews: [],
    authenticate: auth.authenticate,
    auth,
  }).listen(0, "127.0.0.1");
  await once(server, "listening");
  running.push(server);
  const base = `http://127.0.0.1:${server.address().port}`;
  async function request(path, options = {}) {
    const {
      token,
      raw,
      payload,
      method = path === "/auth/me" ? "GET" : "POST",
      headers = {},
    } = options;
    const response = await fetch(base + path, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
      body:
        method === "GET" || method === "HEAD"
          ? undefined
          : (raw ??
            JSON.stringify(
              Object.hasOwn(options, "payload")
                ? payload
                : { email: record.email, password },
            )),
      signal: AbortSignal.timeout(5000),
    });
    const text = await response.text();
    return { response, text, body: text ? JSON.parse(text) : null };
  }
  return {
    request,
    record,
    user,
    sessions,
    auth,
    store,
    advance(ms) {
      now = new Date(now.getTime() + ms);
    },
  };
}

test("password hashing uses random salts and constant-time verification", async () => {
  const second = await hashPassword(password);
  assert.notEqual(second, passwordHash);
  assert.match(second, /^scrypt\$32768\$8\$3\$/);
  assert.equal(await verifyPassword(password, second), true);
  assert.equal(
    await verifyPassword(randomBytes(24).toString("hex"), second),
    false,
  );
  assert.equal(await verifyPassword(password, "not-a-hash"), false);
});

test("login issues a one-hour opaque token; me resolves current role/classes; only hash is stored", async () => {
  const f = await fixture();
  const result = await f.request("/auth/login", {
    payload: { email: "  TA@EXAMPLE.TEST ", password },
  });
  assert.equal(result.response.status, 200);
  assert.equal(result.response.headers.get("cache-control"), "no-store");
  assert.match(result.body.token, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(result.body.expiresAt, "2026-11-23T03:00:00.000Z");
  assert.deepEqual(result.body.user, f.user);
  assert.ok(
    !result.text.includes(password) && !result.text.includes(passwordHash),
  );
  assert.ok(f.sessions.has(tokenHash(result.body.token)));
  assert.ok(!f.sessions.has(result.body.token));
  f.user.role = "student";
  f.user.classIds = ["class-02"];
  const me = await f.request("/auth/me", { token: result.body.token });
  assert.equal(me.response.status, 200);
  assert.deepEqual(me.body, f.user);
});

test("wrong password and missing account return the same sanitized 401 and no session", async () => {
  const f = await fixture();
  const wrong = randomBytes(24).toString("hex");
  const first = await f.request("/auth/login", {
    payload: { email: f.record.email, password: wrong },
  });
  const second = await f.request("/auth/login", {
    payload: { email: "missing@example.test", password: wrong },
  });
  for (const result of [first, second]) {
    assert.equal(result.response.status, 401);
    assert.equal(result.response.headers.get("www-authenticate"), "Bearer");
    assert.equal(result.response.headers.get("cache-control"), "no-store");
    assert.equal(result.body.type, "urn:leetkob:problem:unauthenticated");
    assert.ok(
      !result.text.includes(wrong) && !result.text.includes(passwordHash),
    );
  }
  assert.deepEqual(first.body, second.body);
  assert.equal(f.sessions.size, 0);
});

test("expired sessions fail at exact expiry, and logout is idempotent and revokes access", async () => {
  const f = await fixture();
  const first = await f.request("/auth/login");
  f.advance(sessionDurationMs);
  assert.equal(
    (await f.request("/auth/me", { token: first.body.token })).response.status,
    401,
  );
  const second = await f.request("/auth/login");
  assert.notEqual(first.body.token, second.body.token);
  for (let i = 0; i < 2; i++)
    assert.equal(
      (await f.request("/auth/logout", { token: second.body.token })).response
        .status,
      204,
    );
  assert.equal(
    (await f.request("/auth/me", { token: second.body.token })).response.status,
    401,
  );
  assert.equal((await f.request("/auth/me")).response.status, 401);
  assert.equal(
    (await f.request("/auth/logout", { token: "not-a-token" })).response.status,
    401,
  );
});

test("a password changed during verification cannot mint a session from the old hash", async () => {
  const f = await fixture();
  const old = f.store.saveSession;
  f.store.saveSession = async (...args) => {
    f.record.passwordHash = "changed";
    return old(...args);
  };
  assert.equal((await f.request("/auth/login")).response.status, 401);
  assert.equal(f.sessions.size, 0);
});

test("login is throttled before password work, with bounded window and Retry-After", async () => {
  const f = await fixture();
  let lookups = 0;
  f.store.findUser = async () => {
    lookups++;
    return undefined;
  };
  const wrong = randomBytes(24).toString("hex");
  for (let i = 0; i < 20; i++)
    assert.equal(
      (
        await f.request("/auth/login", {
          payload: { email: "missing@example.test", password: wrong },
        })
      ).response.status,
      401,
    );
  const blocked = await f.request("/auth/login");
  assert.equal(blocked.response.status, 429);
  assert.equal(blocked.response.headers.get("retry-after"), "60");
  assert.equal(lookups, 20);
  f.advance(60_000);
  assert.equal((await f.request("/auth/login")).response.status, 401);
});

for (const payload of [
  null,
  [],
  {},
  { email: "x", password: "x" },
  { email: "a@example.test", password: "" },
  { email: "a@example.test", password: "x", role: "admin" },
]) {
  test(`auth body validation rejects ${JSON.stringify(payload)}`, async () => {
    const f = await fixture();
    assert.equal(
      (await f.request("/auth/login", { payload })).response.status,
      400,
    );
  });
}
test("auth checks methods, query, media type, malformed JSON and payload limit", async () => {
  const f = await fixture();
  const method = await f.request("/auth/login", { method: "GET" });
  assert.equal(method.response.status, 405);
  assert.equal(method.response.headers.get("allow"), "POST");
  assert.equal((await f.request("/auth/login?x=1")).response.status, 400);
  assert.equal(
    (await f.request("/auth/login", { raw: "{" })).response.status,
    400,
  );
  assert.equal(
    (
      await f.request("/auth/login", {
        headers: { "Content-Type": "text/plain" },
      })
    ).response.status,
    415,
  );
  assert.equal(
    (await f.request("/auth/login", { raw: " ".repeat(8193) })).response.status,
    413,
  );
  f.store.findUser = async () => {
    throw new Error("private-db-secret");
  };
  const failure = await f.request("/auth/login");
  assert.equal(failure.response.status, 500);
  assert.ok(!failure.text.includes("private-db-secret"));
});
