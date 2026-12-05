export function loginDestination(
  role: "student" | "ta" | "admin",
  returnTo: unknown,
): string {
  if (returnTo === "/profile") return returnTo;
  if (role === "admin")
    return typeof returnTo === "string" &&
      /^\/admin\/classes(?:\/class-[a-z0-9][a-z0-9-]{0,59})?$/.test(returnTo)
      ? returnTo
      : "/";
  if (typeof returnTo === "string") {
    const shared =
      /^\/(?:classes(?:\/class-[a-z0-9][a-z0-9-]{0,59})?|labs(?:\/lab-[a-z0-9][a-z0-9-]{0,59})?|submissions)(?:\?[^#\r\n]*)?$/;
    const taOnly = /^\/(?:labs\/new|reviews)(?:\?[^#\r\n]*)?$/;
    if (shared.test(returnTo) || (role === "ta" && taOnly.test(returnTo)))
      return returnTo;
  }
  return role === "student" ? "/classes" : "/labs";
}
