import { createHash, createHmac } from "node:crypto";

export function sha256(bytes) {
  try {
    return createHash("sha256").update(bytes).digest();
  } catch {
    return new Uint8Array();
  }
}

export function hmacSha256(key, bytes) {
  try {
    return createHmac("sha256", key).update(bytes).digest();
  } catch {
    return new Uint8Array();
  }
}
