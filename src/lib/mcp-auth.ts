import crypto from "node:crypto";
import { constantTimeEqual } from "./auth";
import { connectToDatabase } from "./db";
import { getServerEnv } from "./env";
import { McpClientModel } from "@/models/McpClient";
import { McpLogModel, type McpLogEvent } from "@/models/McpLog";

const OAUTH_ACCESS_TTL_SECONDS = 3600; // 1 hour
const OAUTH_REFRESH_TTL_SECONDS = 30 * 24 * 3600; // 30 days
const OAUTH_CODE_TTL_SECONDS = 300; // 5 minutes

export function hashClientSecret(plainSecret: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(plainSecret, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyClientSecret(
  plainSecret: string,
  storedHash: string
): boolean {
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;

  const derivedHex = crypto.scryptSync(plainSecret, salt, 64).toString("hex");
  return constantTimeEqual(derivedHex, expectedHex);
}

export function generateMcpCredentials(): {
  clientId: string;
  clientSecret: string;
  secretPrefix: string;
  secretHash: string;
} {
  const clientId = `gbx_live_${crypto.randomBytes(12).toString("hex")}`;
  const clientSecret = `gbx_sec_${crypto.randomBytes(24).toString("base64url")}`;
  const secretPrefix = clientSecret.slice(0, 14);
  const secretHash = hashClientSecret(clientSecret);
  return { clientId, clientSecret, secretPrefix, secretHash };
}

function hmacSign(payloadB64: string, purpose: string): string {
  const { workspaceKey } = getServerEnv();
  return crypto
    .createHmac("sha256", `${workspaceKey}:${purpose}`)
    .update(payloadB64)
    .digest("base64url");
}

export function signOAuthAuthCode(params: {
  clientId: string;
  redirectUri: string;
  codeChallenge?: string;
  codeChallengeMethod?: string;
}): string {
  const exp = Math.floor(Date.now() / 1000) + OAUTH_CODE_TTL_SECONDS;
  const nonce = crypto.randomBytes(8).toString("hex");
  const payloadB64 = Buffer.from(
    JSON.stringify({ ...params, exp, nonce }),
    "utf8"
  ).toString("base64url");
  const sig = hmacSign(payloadB64, "mcp-auth-code");
  return `${payloadB64}.${sig}`;
}

export function verifyOAuthAuthCode(
  code: string,
  expected: {
    clientId: string;
    redirectUri?: string;
    codeVerifier?: string;
  }
): { valid: boolean; reason?: string } {
  const parts = code.split(".");
  if (parts.length !== 2) return { valid: false, reason: "Malformed code" };
  const [payloadB64, sig] = parts;
  if (!payloadB64 || !sig) return { valid: false, reason: "Malformed code" };

  if (!constantTimeEqual(sig, hmacSign(payloadB64, "mcp-auth-code"))) {
    return { valid: false, reason: "Invalid authorization code signature" };
  }

  let claims: {
    clientId?: string;
    redirectUri?: string;
    codeChallenge?: string;
    codeChallengeMethod?: string;
    exp?: number;
  };
  try {
    claims = JSON.parse(
      Buffer.from(payloadB64, "base64url").toString("utf8")
    ) as typeof claims;
  } catch {
    return { valid: false, reason: "Corrupt authorization code" };
  }

  if (!claims.exp || Math.floor(Date.now() / 1000) > claims.exp) {
    return { valid: false, reason: "Authorization code expired" };
  }
  if (claims.clientId !== expected.clientId) {
    return { valid: false, reason: "Client ID mismatch" };
  }
  if (
    expected.redirectUri &&
    claims.redirectUri &&
    claims.redirectUri !== expected.redirectUri
  ) {
    return { valid: false, reason: "Redirect URI mismatch" };
  }

  if (claims.codeChallenge) {
    if (!expected.codeVerifier) {
      return { valid: false, reason: "Missing PKCE code_verifier" };
    }
    const method = (claims.codeChallengeMethod ?? "S256").toUpperCase();
    if (method === "S256") {
      const computed = crypto
        .createHash("sha256")
        .update(expected.codeVerifier)
        .digest("base64url");
      if (!constantTimeEqual(computed, claims.codeChallenge)) {
        return { valid: false, reason: "Invalid PKCE code_verifier" };
      }
    } else if (method === "PLAIN") {
      if (!constantTimeEqual(expected.codeVerifier, claims.codeChallenge)) {
        return { valid: false, reason: "Invalid PKCE code_verifier" };
      }
    } else {
      return { valid: false, reason: "Unsupported PKCE method" };
    }
  }

  return { valid: true };
}

export function signOAuthTokens(clientId: string): {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
} {
  const now = Math.floor(Date.now() / 1000);

  const accessPayload = Buffer.from(
    JSON.stringify({
      sub: clientId,
      exp: now + OAUTH_ACCESS_TTL_SECONDS,
      jti: crypto.randomBytes(8).toString("hex"),
      scope: "mcp:read",
    }),
    "utf8"
  ).toString("base64url");

  const refreshPayload = Buffer.from(
    JSON.stringify({
      sub: clientId,
      exp: now + OAUTH_REFRESH_TTL_SECONDS,
      jti: crypto.randomBytes(8).toString("hex"),
      typ: "refresh",
    }),
    "utf8"
  ).toString("base64url");

  return {
    accessToken: `${accessPayload}.${hmacSign(accessPayload, "mcp-oauth")}`,
    refreshToken: `${refreshPayload}.${hmacSign(refreshPayload, "mcp-refresh")}`,
    expiresIn: OAUTH_ACCESS_TTL_SECONDS,
  };
}

export function verifyOAuthRefreshToken(
  refreshToken: string,
  expectedClientId: string
): boolean {
  const parts = refreshToken.split(".");
  if (parts.length !== 2) return false;
  const [payloadB64, sig] = parts;
  if (!payloadB64 || !sig) return false;

  if (!constantTimeEqual(sig, hmacSign(payloadB64, "mcp-refresh"))) {
    return false;
  }

  try {
    const claims = JSON.parse(
      Buffer.from(payloadB64, "base64url").toString("utf8")
    ) as { sub?: string; exp?: number; typ?: string };
    if (claims.typ !== "refresh") return false;
    if (claims.sub !== expectedClientId) return false;
    if (!claims.exp || Math.floor(Date.now() / 1000) > claims.exp) return false;
    return true;
  } catch {
    return false;
  }
}

export async function verifyMcpBearerToken(
  authHeader: string | null
): Promise<{ valid: boolean; clientId?: string; reason?: string }> {
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return { valid: false, reason: "Missing Bearer token" };
  }

  const token = authHeader.slice(7).trim();
  const parts = token.split(".");
  if (parts.length !== 2) {
    return { valid: false, reason: "Malformed token" };
  }

  const [payloadB64, sig] = parts;
  if (!payloadB64 || !sig) {
    return { valid: false, reason: "Malformed token" };
  }

  if (!constantTimeEqual(sig, hmacSign(payloadB64, "mcp-oauth"))) {
    return { valid: false, reason: "Invalid token signature" };
  }

  let claims: { sub?: string; exp?: number };
  try {
    claims = JSON.parse(
      Buffer.from(payloadB64, "base64url").toString("utf8")
    ) as { sub?: string; exp?: number };
  } catch {
    return { valid: false, reason: "Invalid token claims" };
  }

  if (!claims.sub || !claims.exp) {
    return { valid: false, reason: "Incomplete token claims" };
  }

  if (Math.floor(Date.now() / 1000) > claims.exp) {
    return { valid: false, reason: "Token expired" };
  }

  await connectToDatabase();
  const client = await McpClientModel.findOne({
    clientId: String(claims.sub),
  })
    .lean()
    .exec();

  if (!client || client.isRevoked) {
    return { valid: false, reason: "Client revoked or not found" };
  }

  void McpClientModel.updateOne(
    { clientId: client.clientId },
    { $set: { lastUsedAt: new Date() } }
  ).exec();

  return { valid: true, clientId: client.clientId };
}

export async function recordMcpLog(entry: {
  event: McpLogEvent;
  toolName?: string;
  status: "success" | "error" | "denied";
  detail: string;
  ip?: string;
}): Promise<void> {
  try {
    await connectToDatabase();
    await McpLogModel.create({
      event: entry.event,
      toolName: (entry.toolName ?? "").slice(0, 80),
      status: entry.status,
      detail: entry.detail.slice(0, 300),
      ip: (entry.ip ?? "unknown").slice(0, 64),
      isDeleted: false,
      deletedAt: null,
    });
  } catch {
    // Never fail primary request on audit log write
  }
}
