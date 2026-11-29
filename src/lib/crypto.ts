// server-only: imports Node crypto and server encryption secrets; never import from client components.
import * as crypto from "crypto";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12;

function getEncryptionKey(): Buffer {
  const rawKey =
    process.env.ENCRYPTION_KEY ||
    process.env.BETTER_AUTH_SECRET ||
    "dev-fallback-key-32-chars-long-for-aes-256-gcm";
  return crypto.createHash("sha256").update(rawKey).digest();
}

/**
 * Encrypt sensitive clinical or PII text at rest using AES-256-GCM.
 * Output format: gcm:<iv_hex>:<authTag_hex>:<ciphertext_hex>
 */
export function encryptField(plainText: string | null | undefined): string | null {
  if (!plainText) return null;

  try {
    const key = getEncryptionKey();
    const iv = crypto.randomBytes(IV_LENGTH);
    const cipher = crypto.createCipheriv(ALGORITHM, key, iv);

    let encrypted = cipher.update(plainText, "utf8", "hex");
    encrypted += cipher.final("hex");

    const authTag = cipher.getAuthTag();
    return `gcm:${iv.toString("hex")}:${authTag.toString("hex")}:${encrypted}`;
  } catch (err) {
    console.error("Encryption failed:", err);
    return plainText; // Fail safe
  }
}

/**
 * Decrypt AES-256-GCM encrypted field.
 * Handles unencrypted/legacy plain text gracefully.
 */
export function decryptField(cipherText: string | null | undefined): string | null {
  if (!cipherText) return null;

  // If plain text or not formatted with our prefix, return as is
  if (!cipherText.startsWith("gcm:")) {
    return cipherText;
  }

  try {
    const parts = cipherText.split(":");
    if (parts.length !== 4) return cipherText;

    const [, ivHex, tagHex, encryptedHex] = parts;
    const key = getEncryptionKey();
    const iv = Buffer.from(ivHex, "hex");
    const authTag = Buffer.from(tagHex, "hex");

    const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
    decipher.setAuthTag(authTag);

    let decrypted = decipher.update(encryptedHex, "hex", "utf8");
    decrypted += decipher.final("utf8");

    return decrypted;
  } catch (err) {
    console.error("Decryption failed:", err);
    return cipherText;
  }
}
