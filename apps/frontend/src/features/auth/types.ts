export interface SessionUser {
  userId: string;
  email: string;
  userCode?: string | null;
  fullName?: string | null;
  role: "admin" | "ta" | "student";
  classIds: string[];
}

export interface Session {
  token: string;
  accessToken?: string;
  refreshToken?: string;
  expiresAt: string;
  user: SessionUser;
}
