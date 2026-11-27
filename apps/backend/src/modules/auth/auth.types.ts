export interface Principal {
  // Stable database identity, resolved by the authenticator (never request data).
  userId?: string;
  role: "ta" | "student" | "admin";
  classIds: readonly string[];
}

export interface AuthLocals {
  principal: Principal;
}

export interface SessionUser extends Principal {
  userId: string;
  email: string;
  userCode?: string | null;
  fullName?: string | null;
}

export interface AuthRecord {
  userId: string;
  email: string;
  passwordHash: string;
  lockedAt?: Date | null;
}

export interface AuthStore {
  findUser(email: string): Promise<AuthRecord | undefined>;
  saveSession(
    userId: string,
    passwordHash: string,
    tokenHash: string,
    createdAt: Date,
    expiresAt: Date,
  ): Promise<boolean>;
  resolveSession(
    tokenHash: string,
    now: Date,
  ): Promise<SessionUser | undefined>;
  revokeSession(tokenHash: string, now: Date): Promise<void>;
  updatePasswordHash?(
    userId: string,
    expectedOldHash: string,
    newHash: string,
  ): Promise<void>;
}
