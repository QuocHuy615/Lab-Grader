import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import { after, before, test } from "node:test";
import { createApp } from "../src/app.ts";
import {
  createAuthService,
  tokenHash,
} from "../src/modules/auth/auth.service.ts";
import { hashPassword } from "../src/modules/auth/auth.password.ts";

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

async function jwtFixture() {
  let now = new Date("2026-11-26T00:00:00.000Z");
  const record = {
    userId: randomUUID(),
    email: "student@example.test",
    passwordHash,
  };
  const user = {
    userId: record.userId,
    email: record.email,
    role: "student",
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
  const auth = createAuthService(store, () => now, {
    secret: "test-access-secret-32-chars-minimum",
    refreshSecret: "test-refresh-secret-32-chars-minimum",
    accessExpiresInSeconds: 60,
    refreshExpiresInSeconds: 3600,
  });
  const server = createApp({
    labs: [],
    reviews: [],
    frontendUrl: "http://127.0.0.1:5173",
    authenticate: auth.authenticate,
    auth,
  }).listen(0, "127.0.0.1");
  await once(server, "listening");
  running.push(server);
  const base = `http://127.0.0.1:${server.address().port}`;
  return {
    base,
    record,
    user,
    sessions,
    advance(ms) {
      now = new Date(now.getTime() + ms);
    },
  };
}

test("JWT login issues accessToken and refreshToken; refresh-token mints a new accessToken and logout revokes both", async () => {
  const f = await jwtFixture();

  const loginRes = await fetch(f.base + "/auth/login", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: "http://127.0.0.1:5173",
    },
    body: JSON.stringify({ email: f.record.email, password }),
  });
  assert.equal(loginRes.status, 200);
  assert.equal(
    loginRes.headers.get("access-control-allow-origin"),
    "http://127.0.0.1:5173",
  );
  const loginBody = await loginRes.json();
  assert.equal(typeof loginBody.accessToken, "string");
  assert.equal(typeof loginBody.refreshToken, "string");
  assert.equal(loginBody.token, loginBody.accessToken);
  assert.equal(loginBody.accessToken.split(".").length, 3);
  assert.equal(loginBody.refreshToken.split(".").length, 3);
  assert.ok(!f.sessions.has(tokenHash(loginBody.accessToken)));

  const meRes = await fetch(f.base + "/auth/me", {
    headers: { Authorization: `Bearer ${loginBody.accessToken}` },
  });
  assert.equal(meRes.status, 200);
  assert.deepEqual(await meRes.json(), f.user);

  // Advance past accessToken TTL (60s), refreshToken (3600s) is still valid.
  f.advance(61_000);
  const expiredMe = await fetch(f.base + "/auth/me", {
    headers: { Authorization: `Bearer ${loginBody.accessToken}` },
  });
  assert.equal(expiredMe.status, 401);

  const refreshRes = await fetch(f.base + "/auth/refresh-token", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refreshToken: loginBody.refreshToken }),
  });
  assert.equal(refreshRes.status, 200);
  const refreshBody = await refreshRes.json();
  assert.equal(typeof refreshBody.accessToken, "string");
  assert.notEqual(refreshBody.accessToken, loginBody.accessToken);

  const meAfterRefresh = await fetch(f.base + "/auth/me", {
    headers: { Authorization: `Bearer ${refreshBody.accessToken}` },
  });
  assert.equal(meAfterRefresh.status, 200);

  // Logout revokes the underlying session so neither accessToken nor refreshToken works.
  const logoutRes = await fetch(f.base + "/auth/logout", {
    method: "POST",
    headers: { Authorization: `Bearer ${refreshBody.accessToken}` },
  });
  assert.equal(logoutRes.status, 204);

  const meAfterLogout = await fetch(f.base + "/auth/me", {
    headers: { Authorization: `Bearer ${refreshBody.accessToken}` },
  });
  assert.equal(meAfterLogout.status, 401);

  const refreshAfterLogout = await fetch(f.base + "/auth/refresh-token", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refreshToken: loginBody.refreshToken }),
  });
  assert.equal(refreshAfterLogout.status, 401);
});
