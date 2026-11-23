export interface Principal {
  // Stable database identity, resolved by the authenticator (never request data).
  userId?: string;
  role: "ta" | "student" | "admin";
  classIds: readonly string[];
}

export interface AuthLocals {
  principal: Principal;
}
