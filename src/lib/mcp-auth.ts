import crypto from "node:crypto";
import { constantTimeEqual } from "./auth";
import { connectToDatabase } from "./db";
import { getServerEnv } from "./env";
import { McpClientModel } from "@/models/McpClient";
import { McpLogModel, type McpLogEvent } from "@/models/McpLog";

const OAUTH_TOKEN_TTL_SECONDS = 3600; // 1 hour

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

export function signOAuthAccessToken(clientId: string): {
  accessToken: string;
  expiresIn: number;
} {
  const { workspaceKey } = getServerEnv();
  const exp = Math.floor(Date.now() / 1000) + OAUTH_TOKEN_TTL_SECONDS;
  const jti = crypto.randomBytes(8).toString("hex");
  const payload = Buffer.from(
    JSON.stringify({ sub: clientId, exp, jti, scope: "mcp:read mcp:write" }),
    "utf8"
  ).toString("base64url");

  const sig = crypto
    .createHmac("sha256", `${workspaceKey}:mcp-oauth`)
    .update(payload)
    .digest("base64url");

  return {
    accessToken: `${payload}.${sig}`,
    expiresIn: OAUTH_TOKEN_TTL_SECONDS,
  };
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

  const { workspaceKey } = getServerEnv();
  const expectedSig = crypto
    .createHmac("sha256", `${workspaceKey}:mcp-oauth`)
    .update(payloadB64)
    .digest("base64url");

  if (!constantTimeEqual(sig, expectedSig)) {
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

  // Update lastUsedAt in background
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
    });
  } catch {
    // Never fail primary request on audit log write
  }
}
