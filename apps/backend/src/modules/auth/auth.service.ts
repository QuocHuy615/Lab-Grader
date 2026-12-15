import { createHash, randomBytes } from "node:crypto";
import jwt from "jsonwebtoken";
import {
  hashPassword,
  needsPasswordRehash,
  verifyPassword,
} from "./auth.password.js";
import type { AuthStore } from "./auth.types.js";

export class AuthenticationError extends Error {
  constructor() {
    super("Email or password is incorrect.");
    this.name = "AuthenticationError";
  }
}

export class AccountLockedError extends Error {
  constructor() {
    super("Account is locked.");
    this.name = "AccountLockedError";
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

export interface JwtAuthOptions {
  secret: string;
  refreshSecret?: string;
  accessExpiresInSeconds?: number;
  refreshExpiresInSeconds?: number;
}

interface JwtPayload {
  sub: string;
  sid: string;
  role?: string;
  type: "access" | "refresh";
}

function verifyJwtToken(
  token: string,
  secret: string,
  expectedType: "access" | "refresh",
  nowSeconds: number,
): JwtPayload | undefined {
  try {
    const decoded = jwt.verify(token, secret, {
      algorithms: ["HS256"],
      clockTimestamp: nowSeconds,
    });
    if (
      !decoded ||
      typeof decoded !== "object" ||
      decoded.type !== expectedType ||
      typeof decoded.sub !== "string" ||
      typeof decoded.sid !== "string" ||
      !tokenPattern.test(decoded.sid)
    ) {
      return undefined;
    }
    return decoded as JwtPayload;
  } catch {
    return undefined;
  }
}

export function createAuthService(
  store: AuthStore,
  clock: () => Date = () => new Date(),
  jwtOptions?: JwtAuthOptions,
) {
  const attempts = new Map<string, { count: number; until: number }>();
  const accessSecret = jwtOptions?.secret;
  const refreshSecret = jwtOptions?.refreshSecret ?? accessSecret;
  const accessTtlSeconds = jwtOptions?.accessExpiresInSeconds ?? 900;
  const refreshTtlSeconds = jwtOptions?.refreshExpiresInSeconds ?? 604_800;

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
      if (record.lockedAt) throw new AccountLockedError();

      const sessionToken = randomBytes(32).toString("base64url");
      const sessionExpiresAt = new Date(
        time + (accessSecret ? refreshTtlSeconds * 1000 : sessionDurationMs),
      );
      if (
        !(await store.saveSession(
          record.userId,
          record.passwordHash,
          tokenHash(sessionToken),
          now,
          sessionExpiresAt,
        ))
      )
        throw new AuthenticationError();
      const user = await store.resolveSession(tokenHash(sessionToken), now);
      if (!user) throw new AuthenticationError();

      if (
        store.updatePasswordHash &&
        needsPasswordRehash(record.passwordHash)
      ) {
        const upgradedHash = await hashPassword(password);
        await store.updatePasswordHash(
          record.userId,
          record.passwordHash,
          upgradedHash,
        );
      }

      if (
        store.updatePasswordHash &&
        needsPasswordRehash(record.passwordHash)
      ) {
        const upgradedHash = await hashPassword(password);
        await store.updatePasswordHash(
          record.userId,
          record.passwordHash,
          upgradedHash,
        );
      }

      if (accessSecret && refreshSecret) {
        const nowSeconds = Math.floor(time / 1000);
        const accessToken = jwt.sign(
          {
            sub: record.userId,
            sid: sessionToken,
            role: user.role,
            type: "access",
            iat: nowSeconds,
            exp: nowSeconds + accessTtlSeconds,
          },
          accessSecret,
          { algorithm: "HS256" },
        );
        const refreshToken = jwt.sign(
          {
            sub: record.userId,
            sid: sessionToken,
            type: "refresh",
            iat: nowSeconds,
            exp: nowSeconds + refreshTtlSeconds,
          },
          refreshSecret,
          { algorithm: "HS256" },
        );
        return {
          token: accessToken,
          accessToken,
          refreshToken,
          expiresAt: sessionExpiresAt.toISOString(),
          user,
        };
      }

      return {
        token: sessionToken,
        expiresAt: sessionExpiresAt.toISOString(),
        user,
      };
    },

    async authenticate(token: string) {
      const now = clock();
      if (tokenPattern.test(token)) {
        return store.resolveSession(tokenHash(token), now);
      }
      if (!accessSecret) return undefined;
      const payload = verifyJwtToken(
        token,
        accessSecret,
        "access",
        Math.floor(now.getTime() / 1000),
      );
      if (!payload) return undefined;
      return store.resolveSession(tokenHash(payload.sid), now);
    },

    async refresh(refreshToken: string) {
      if (!accessSecret || !refreshSecret) throw new AuthenticationError();
      const now = clock();
      const nowSeconds = Math.floor(now.getTime() / 1000);
      const payload = verifyJwtToken(
        refreshToken,
        refreshSecret,
        "refresh",
        nowSeconds,
      );
      if (!payload) throw new AuthenticationError();
      const user = await store.resolveSession(tokenHash(payload.sid), now);
      if (!user) throw new AuthenticationError();
      const accessToken = jwt.sign(
        {
          sub: user.userId,
          sid: payload.sid,
          role: user.role,
          type: "access",
          iat: nowSeconds,
          exp: nowSeconds + accessTtlSeconds,
        },
        accessSecret,
        { algorithm: "HS256" },
      );
      return {
        accessToken,
        expiresAt: new Date(
          (nowSeconds + accessTtlSeconds) * 1000,
        ).toISOString(),
        user,
      };
    },

    async logout(token: string) {
      const now = clock();
      if (tokenPattern.test(token)) {
        await store.revokeSession(tokenHash(token), now);
        return;
      }
      if (!accessSecret) throw new AuthenticationError();
      const payload = verifyJwtToken(
        token,
        accessSecret,
        "access",
        Math.floor(now.getTime() / 1000),
      );
      if (!payload) throw new AuthenticationError();
      await store.revokeSession(tokenHash(payload.sid), now);
    },
  };
}

export type AuthService = ReturnType<typeof createAuthService>;
