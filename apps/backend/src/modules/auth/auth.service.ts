import { createHash, randomBytes } from "node:crypto";
import { hashPassword, verifyPassword } from "./auth.password.js";
import type { AuthStore } from "./auth.types.js";

export class AuthenticationError extends Error {
  constructor() {
    super("Email or password is incorrect.");
    this.name = "AuthenticationError";
  }
}
export class LoginRateError extends Error {
  constructor() {
    super("Too many login attempts. Try again later.");
    this.name = "LoginRateError";
  }
}
export function tokenHash(token: string) {
  return createHash("sha256").update(token).digest("hex");
}
const dummyHash = hashPassword(randomBytes(32).toString("hex"));
const tokenPattern = /^[A-Za-z0-9_-]{43}$/;
export const sessionDurationMs = 60 * 60 * 1000;

export function createAuthService(
  store: AuthStore,
  clock: () => Date = () => new Date(),
) {
  const attempts = new Map<string, { count: number; until: number }>();
  return {
    async login(email: string, password: string, client: string) {
      const now = clock();
      const time = now.getTime();
      if (attempts.size >= 10_000) {
        for (const [key, value] of attempts)
          if (value.until <= time) attempts.delete(key);
        if (!attempts.has(client) && attempts.size >= 10_000)
          throw new LoginRateError();
      }
      let attempt = attempts.get(client);
      if (!attempt || attempt.until <= time) {
        attempt = { count: 0, until: time + 60_000 };
        attempts.set(client, attempt);
      }
      if (++attempt.count > 20) throw new LoginRateError();
      const record = await store.findUser(email);
      const verified = await verifyPassword(
        password,
        record?.passwordHash ?? (await dummyHash),
      );
      if (!record || !verified) throw new AuthenticationError();
      const token = randomBytes(32).toString("base64url");
      const expiresAt = new Date(time + sessionDurationMs);
      if (
        !(await store.saveSession(
          record.userId,
          record.passwordHash,
          tokenHash(token),
          now,
          expiresAt,
        ))
      )
        throw new AuthenticationError();
      const user = await store.resolveSession(tokenHash(token), now);
      if (!user) throw new AuthenticationError();
      return { token, expiresAt: expiresAt.toISOString(), user };
    },
    async authenticate(token: string) {
      if (!tokenPattern.test(token)) return undefined;
      return store.resolveSession(tokenHash(token), clock());
    },
    async logout(token: string) {
      if (!tokenPattern.test(token)) throw new AuthenticationError();
      await store.revokeSession(tokenHash(token), clock());
    },
  };
}
export type AuthService = ReturnType<typeof createAuthService>;
