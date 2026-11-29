import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import { after, before, test } from "node:test";
import { createApp } from "../src/app.ts";
import { hashPassword } from "../src/modules/auth/auth.password.ts";
import { createAuthService } from "../src/modules/auth/auth.service.ts";
import { AdminUserError } from "../src/modules/users/admin-user.types.ts";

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
  const adminId = randomUUID();
  const taId = randomUUID();
  const studentId = randomUUID();
  const users = [
    {
      userId: adminId,
      email: "admin@example.test",
      role: "admin",
      lockedAt: null,
      createdAt: new Date("2026-11-20T00:00:00.000Z"),
      classCount: 0,
    },
    {
      userId: taId,
      email: "ta1@example.test",
      role: "ta",
      lockedAt: null,
      createdAt: new Date("2026-11-21T00:00:00.000Z"),
      classCount: 2,
    },
    {
      userId: studentId,
      email: "student1@example.test",
      role: "student",
      lockedAt: null,
      createdAt: new Date("2026-11-22T00:00:00.000Z"),
      classCount: 1,
    },
  ];
  const sessions = new Map();
  const authStore = {
    async findUser(email) {
      const u = users.find((x) => x.email === email);
      return u
        ? {
            userId: u.userId,
            email: u.email,
            passwordHash,
            lockedAt: u.lockedAt,
          }
        : undefined;
    },
    async saveSession(userId, _hash, tokenH, createdAt, expiresAt) {
      sessions.set(tokenH, { userId, createdAt, expiresAt, revoked: false });
      return true;
    },
    async resolveSession(tokenH, now) {
      const s = sessions.get(tokenH);
      if (!s || s.revoked || s.expiresAt <= now) return undefined;
      const u = users.find((x) => x.userId === s.userId);
      if (!u || u.lockedAt !== null) return undefined;
      return {
        userId: u.userId,
        email: u.email,
        role: u.role,
        classIds: [],
      };
    },
    async revokeSession(tokenH) {
      const s = sessions.get(tokenH);
      if (s) s.revoked = true;
    },
  };
  const auth = createAuthService(authStore);

  const adminUserStore = {
    async listUsers(actorId, query) {
      const actor = users.find((u) => u.userId === actorId);
      if (!actor || actor.role !== "admin" || actor.lockedAt !== null)
        throw new AdminUserError("forbidden");
      const filtered = users.filter((u) => {
        if (query.search && !u.email.includes(query.search.toLowerCase()))
          return false;
        if (query.role && u.role !== query.role) return false;
        if (query.status === "locked" && u.lockedAt === null) return false;
        if (query.status === "active" && u.lockedAt !== null) return false;
        return true;
      });
      const total = filtered.length;
      const totalPages = Math.max(1, Math.ceil(total / query.pageSize));
      const offset = (query.page - 1) * query.pageSize;
      const items = filtered
        .slice(offset, offset + query.pageSize)
        .map((u) => ({
          userId: u.userId,
          email: u.email,
          role: u.role,
          isLocked: u.lockedAt !== null,
          lockedAt: u.lockedAt ? u.lockedAt.toISOString() : null,
          createdAt: u.createdAt.toISOString(),
          classCount: u.classCount,
        }));
      return {
        items,
        pagination: {
          page: query.page,
          pageSize: query.pageSize,
          total,
          totalPages,
          nextPage: query.page < totalPages ? query.page + 1 : null,
        },
      };
    },
    async createUser(actorId, input) {
      const actor = users.find((u) => u.userId === actorId);
      if (!actor || actor.role !== "admin" || actor.lockedAt !== null)
        throw new AdminUserError("forbidden");
      if (
        users.some((u) => u.email === input.email) ||
        (input.userCode &&
          users.some(
            (u) =>
              u.userCode &&
              u.userCode.toLowerCase() === input.userCode.toLowerCase(),
          ))
      ) {
        throw new AdminUserError("conflict");
      }
      const created = {
        userId: "44444444-4444-4444-8444-444444444444",
        email: input.email,
        userCode: input.userCode ?? null,
        fullName: input.fullName ?? null,
        role: input.role,
        lockedAt: null,
        createdAt: new Date("2026-11-23T00:00:00.000Z"),
        classCount: 0,
      };
      users.push(created);
      return {
        userId: created.userId,
        email: created.email,
        userCode: created.userCode,
        fullName: created.fullName,
        role: created.role,
        isLocked: false,
        lockedAt: null,
        createdAt: created.createdAt.toISOString(),
        classCount: 0,
      };
    },
    async setUserLocked(actorId, targetUserId, locked) {
      const actor = users.find((u) => u.userId === actorId);
      if (!actor || actor.role !== "admin" || actor.lockedAt !== null)
        throw new AdminUserError("forbidden");
      if (targetUserId === actorId)
        throw new AdminUserError(
          "invalid-request",
          "Cannot lock or unlock your own administrator account.",
        );
      const target = users.find((u) => u.userId === targetUserId);
      if (!target) throw new AdminUserError("not-found");
      target.lockedAt = locked ? new Date("2026-11-26T12:00:00.000Z") : null;
      if (locked) {
        for (const s of sessions.values()) {
          if (s.userId === targetUserId) s.revoked = true;
        }
      }
      return {
        userId: target.userId,
        email: target.email,
        role: target.role,
        isLocked: target.lockedAt !== null,
        lockedAt: target.lockedAt ? target.lockedAt.toISOString() : null,
        createdAt: target.createdAt.toISOString(),
        classCount: target.classCount,
      };
    },
  };

  const server = createApp({
    labs: [],
    reviews: [],
    authenticate: auth.authenticate,
    auth,
    adminUserStore,
  }).listen(0, "127.0.0.1");
  await once(server, "listening");
  running.push(server);
  const base = `http://127.0.0.1:${server.address().port}`;

  async function loginAs(email) {
    const res = await fetch(base + "/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    return { status: res.status, body: await res.json() };
  }

  return { base, adminId, taId, studentId, loginAs };
}

test("admin lists users with search, role/status filters, and pagination", async () => {
  const f = await fixture();
  const { body: adminLogin } = await f.loginAs("admin@example.test");
  const token = adminLogin.token;

  const page1 = await fetch(f.base + "/admin/users?page=1&pageSize=2", {
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(page1.status, 200);
  const page1Body = await page1.json();
  assert.equal(page1Body.items.length, 2);
  assert.equal(page1Body.pagination.total, 3);
  assert.equal(page1Body.pagination.totalPages, 2);
  assert.equal(page1Body.pagination.nextPage, 2);

  const searchRes = await fetch(f.base + "/admin/users?search=ta1&role=ta", {
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(searchRes.status, 200);
  const searchBody = await searchRes.json();
  assert.equal(searchBody.items.length, 1);
  assert.equal(searchBody.items[0].email, "ta1@example.test");
});

test("admin can lock and unlock users; locked user cannot login or use existing session", async () => {
  const f = await fixture();
  const { body: adminLogin } = await f.loginAs("admin@example.test");
  const { body: studentLogin } = await f.loginAs("student1@example.test");

  // Lock student
  const lockRes = await fetch(f.base + `/admin/users/${f.studentId}/lock`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminLogin.token}`,
    },
    body: JSON.stringify({ locked: true }),
  });
  assert.equal(lockRes.status, 200);
  const lockBody = await lockRes.json();
  assert.equal(lockBody.isLocked, true);
  assert.ok(lockBody.lockedAt);

  // Existing student session is immediately rejected
  const meLocked = await fetch(f.base + "/auth/me", {
    headers: { Authorization: `Bearer ${studentLogin.token}` },
  });
  assert.equal(meLocked.status, 401);

  // Locked student cannot login
  const blockedLogin = await f.loginAs("student1@example.test");
  assert.equal(blockedLogin.status, 403);

  // Filter locked users
  const lockedList = await fetch(f.base + "/admin/users?status=locked", {
    headers: { Authorization: `Bearer ${adminLogin.token}` },
  });
  assert.equal(lockedList.status, 200);
  const lockedListBody = await lockedList.json();
  assert.equal(lockedListBody.items.length, 1);
  assert.equal(lockedListBody.items[0].userId, f.studentId);

  // Unlock student
  const unlockRes = await fetch(f.base + `/admin/users/${f.studentId}/lock`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminLogin.token}`,
    },
    body: JSON.stringify({ locked: false }),
  });
  assert.equal(unlockRes.status, 200);
  const unlockBody = await unlockRes.json();
  assert.equal(unlockBody.isLocked, false);
  assert.equal(unlockBody.lockedAt, null);

  // Student can login again
  const restoredLogin = await f.loginAs("student1@example.test");
  assert.equal(restoredLogin.status, 200);
});

test("admin user endpoints enforce role, self-lock guard, and input validation", async () => {
  const f = await fixture();
  const { body: adminLogin } = await f.loginAs("admin@example.test");
  const { body: taLogin } = await f.loginAs("ta1@example.test");

  // Non-admin rejected
  assert.equal(
    (
      await fetch(f.base + "/admin/users", {
        headers: { Authorization: `Bearer ${taLogin.token}` },
      })
    ).status,
    403,
  );
  assert.equal((await fetch(f.base + "/admin/users")).status, 401);

  // Self-lock rejected
  assert.equal(
    (
      await fetch(f.base + `/admin/users/${f.adminId}/lock`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminLogin.token}`,
        },
        body: JSON.stringify({ locked: true }),
      })
    ).status,
    400,
  );

  // Validation & method guards
  assert.equal(
    (
      await fetch(f.base + "/admin/users?role=invalid", {
        headers: { Authorization: `Bearer ${adminLogin.token}` },
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await fetch(f.base + "/admin/users", {
        method: "DELETE",
        headers: { Authorization: `Bearer ${adminLogin.token}` },
      })
    ).status,
    405,
  );
});

test("admin can create user accounts and rejects duplicates or invalid input", async () => {
  const f = await fixture();
  const { body: adminLogin } = await f.loginAs("admin@example.test");
  const { body: taLogin } = await f.loginAs("ta1@example.test");

  // Non-admin rejected
  assert.equal(
    (
      await fetch(f.base + "/admin/users", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${taLogin.token}`,
        },
        body: JSON.stringify({
          email: "newuser@example.test",
          password: "secret123",
          role: "student",
        }),
      })
    ).status,
    403,
  );

  // Invalid input rejected
  assert.equal(
    (
      await fetch(f.base + "/admin/users", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminLogin.token}`,
        },
        body: JSON.stringify({
          email: "bad-email",
          password: "123",
          role: "student",
        }),
      })
    ).status,
    400,
  );

  // Valid creation
  const createRes = await fetch(f.base + "/admin/users", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminLogin.token}`,
    },
    body: JSON.stringify({
      email: "  NewUser@example.test ",
      password: "Password123!",
      role: "ta",
      fullName: "Nguyễn Văn A",
      userCode: "GV099",
    }),
  });
  assert.equal(createRes.status, 201);
  const created = await createRes.json();
  assert.equal(created.email, "newuser@example.test");
  assert.equal(created.role, "ta");
  assert.equal(created.fullName, "Nguyễn Văn A");
  assert.equal(created.userCode, "GV099");
  assert.equal(created.isLocked, false);

  // Duplicate email rejected with 409
  const dupRes = await fetch(f.base + "/admin/users", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminLogin.token}`,
    },
    body: JSON.stringify({
      email: "newuser@example.test",
      password: "Password123!",
      role: "student",
    }),
  });
  assert.equal(dupRes.status, 409);
});
