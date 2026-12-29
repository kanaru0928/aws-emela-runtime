import { createHash, createHmac } from "node:crypto";

function hash(algorithm, bytes) {
  try {
    return createHash(algorithm).update(bytes).digest();
  } catch {
    return new Uint8Array();
  }
}

export function sha256(bytes) {
  return hash("sha256", bytes);
}

export function md5(bytes) {
  return hash("md5", bytes);
}

export function hmacSha256(key, bytes) {
  try {
    return createHmac("sha256", key).update(bytes).digest();
  } catch {
    return new Uint8Array();
  }
}
