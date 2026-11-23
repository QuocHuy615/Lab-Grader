import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

// OWASP scrypt configuration: 32 MiB, r=8, p=3. No native npm dependency.
const parameters = { N: 32_768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
function derive(password: string, salt: Buffer) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, 64, parameters, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });
}

export async function hashPassword(password: string): Promise<string> {
  if (!password || Buffer.byteLength(password, "utf8") > 1024)
    throw new Error("Password length is invalid.");
  const salt = randomBytes(16);
  const key = await derive(password, salt);
  return `scrypt$32768$8$3$${salt.toString("hex")}$${key.toString("hex")}`;
}

export async function verifyPassword(
  password: string,
  encoded: string,
): Promise<boolean> {
  const match = /^scrypt\$32768\$8\$3\$([a-f0-9]{32})\$([a-f0-9]{128})$/.exec(
    encoded,
  );
  if (!match || !password || Buffer.byteLength(password, "utf8") > 1024)
    return false;
  return timingSafeEqual(
    await derive(password, Buffer.from(match[1], "hex")),
    Buffer.from(match[2], "hex"),
  );
}
