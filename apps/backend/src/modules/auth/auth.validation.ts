export function loginInput(
  value: unknown,
): { email: string; password: string } | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return;
  const body = value as Record<string, unknown>;
  if (
    Object.keys(body).length !== 2 ||
    !Object.hasOwn(body, "email") ||
    !Object.hasOwn(body, "password")
  )
    return;
  if (typeof body.email !== "string" || typeof body.password !== "string")
    return;
  const email = body.email.trim().toLowerCase();
  if (
    email.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    !body.password ||
    Buffer.byteLength(body.password, "utf8") > 1024
  )
    return;
  return { email, password: body.password };
}

export function bearerToken(authorization: string | undefined) {
  return authorization && /^Bearer ([^\s]+)$/i.exec(authorization)?.[1];
}
