import { scrypt, timingSafeEqual } from "node:crypto";
import bcrypt from "bcryptjs";

const BCRYPT_ROUNDS = 10;
const BCRYPT_PATTERN = /^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/;

// Legacy scrypt fallback so existing seeded accounts remain verifiable.
const legacyScryptParams = { N: 32_768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
function deriveLegacyScrypt(password: string, salt: Buffer) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, 64, legacyScryptParams, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });
}

export function needsPasswordRehash(encoded: string): boolean {
  return !BCRYPT_PATTERN.test(encoded);
}

export async function hashPassword(password: string): Promise<string> {
  if (!password || Buffer.byteLength(password, "utf8") > 1024) {
    throw new Error("Password length is invalid.");
  }
  return bcrypt.hash(password, BCRYPT_ROUNDS);
}

export async function verifyPassword(
  password: string,
  encoded: string,
): Promise<boolean> {
  if (!password || Buffer.byteLength(password, "utf8") > 1024) {
    return false;
  }
  if (BCRYPT_PATTERN.test(encoded)) {
    return bcrypt.compare(password, encoded);
  }
  const legacyMatch =
    /^scrypt\$32768\$8\$3\$([a-f0-9]{32})\$([a-f0-9]{128})$/.exec(encoded);
  if (!legacyMatch) {
    return false;
  }
  return timingSafeEqual(
    await deriveLegacyScrypt(password, Buffer.from(legacyMatch[1], "hex")),
    Buffer.from(legacyMatch[2], "hex"),
  );
}
