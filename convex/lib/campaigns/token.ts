import type { Id } from "../../_generated/dataModel";
import { OPT_OUT_TYPES, type OptOutType } from "./types";

/**
 * Unsubscribe links: `userId.type.signature`, signed with HMAC-SHA256 and
 * the `UNSUBSCRIBE_SECRET` Convex env var. No expiry (old emails must keep
 * working); the signature stops anyone building a link for someone else.
 */
const encoder = new TextEncoder();

function toHex(bytes: ArrayBuffer): string {
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function sign(payload: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return toHex(await crypto.subtle.sign("HMAC", key, encoder.encode(payload)));
}

export function unsubscribeSecret(): string | null {
  const secret = process.env.UNSUBSCRIBE_SECRET;
  return secret && secret.length >= 16 ? secret : null;
}

export async function makeUnsubscribeToken(userId: Id<"users">, type: OptOutType, secret: string): Promise<string> {
  const payload = `${userId}.${type}`;
  return `${payload}.${await sign(payload, secret)}`;
}

/** The user and type in a valid token, else null (constant-time-ish compare). */
export async function readUnsubscribeToken(
  token: string,
  secret: string,
): Promise<{ userId: string; type: OptOutType } | null> {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [userId, type, signature] = parts;
  if (!(OPT_OUT_TYPES as readonly string[]).includes(type)) return null;
  const expected = await sign(`${userId}.${type}`, secret);
  if (expected.length !== signature.length) return null;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ signature.charCodeAt(i);
  return diff === 0 ? { userId, type: type as OptOutType } : null;
}
