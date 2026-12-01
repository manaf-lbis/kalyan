import crypto from "node:crypto";
import { cookies } from "next/headers";
import { getServerEnv } from "./env";

export const ACCESS_TOKEN_COOKIE = "ACCESS_TOKEN";
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

function signPayload(payload: string, secret: string): string {
  return crypto
    .createHmac("sha256", secret)
    .update(payload)
    .digest("base64url");
}

export function constantTimeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) {
    // Still perform a dummy comparison to keep timing uniform
    crypto.timingSafeEqual(bufA, bufA);
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

export function createSignedAccessToken(): string {
  const { workspaceKey } = getServerEnv();
  const issuedAt = Date.now();
  const nonce = crypto.randomBytes(16).toString("hex");
  const payload = `${issuedAt}.${nonce}`;
  const sig = signPayload(payload, workspaceKey);
  return `${payload}.${sig}`;
}

export function verifySignedAccessToken(token: string | undefined): boolean {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 3) return false;

  const [issuedAtStr, nonce, sig] = parts;
  if (!issuedAtStr || !nonce || !sig) return false;

  const issuedAt = Number(issuedAtStr);
  if (!Number.isFinite(issuedAt) || issuedAt <= 0) return false;
  if (Date.now() - issuedAt > SESSION_TTL_MS) return false;

  const { workspaceKey } = getServerEnv();
  const expectedSig = signPayload(`${issuedAtStr}.${nonce}`, workspaceKey);
  return constantTimeEqual(sig, expectedSig);
}

export function verifyWorkspaceKey(candidate: string): boolean {
  const { workspaceKey } = getServerEnv();
  return constantTimeEqual(candidate, workspaceKey);
}

export function verifyQuickUnlockPin(candidate: string): boolean {
  const { quickUnlockPin } = getServerEnv();
  return constantTimeEqual(candidate, quickUnlockPin);
}

export async function isWorkspaceAuthenticated(): Promise<boolean> {
  const cookieStore = await cookies();
  const token = cookieStore.get(ACCESS_TOKEN_COOKIE)?.value;
  return verifySignedAccessToken(token);
}

export async function setAccessTokenCookie(token: string): Promise<void> {
  const { isProduction } = getServerEnv();
  const cookieStore = await cookies();
  cookieStore.set(ACCESS_TOKEN_COOKIE, token, {
    httpOnly: true,
    secure: isProduction,
    sameSite: "strict",
    path: "/",
    maxAge: Math.floor(SESSION_TTL_MS / 1000),
  });
}

export async function clearAccessTokenCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(ACCESS_TOKEN_COOKIE);
}

export class UnauthorizedError extends Error {
  constructor(message = "Workspace locked. Please unlock with PIN or magic URL.") {
    super(message);
    this.name = "UnauthorizedError";
  }
}

export async function requireWorkspaceAuth(): Promise<void> {
  const authed = await isWorkspaceAuthenticated();
  if (!authed) {
    throw new UnauthorizedError();
  }
}
