export interface Principal {
  role: "ta" | "student" | "admin";
  classIds: readonly string[];
}

export interface AuthLocals {
  principal: Principal;
}
