import crypto from "node:crypto";
import type { NextRequest } from "next/server";
import { constantTimeEqual } from "./auth";
import { connectToDatabase } from "./db";
import { McpClientModel } from "@/models/McpClient";
import { McpLogModel, type McpLogEvent } from "@/models/McpLog";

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

function extractClientCredentials(
  req: NextRequest
): { clientId: string; clientSecret: string } | null {
  // 1. Custom headers: X-Client-Id / X-Client-Secret (or X-MCP-Client-Id / X-MCP-Client-Secret)
  const headerId =
    req.headers.get("x-client-id") ?? req.headers.get("x-mcp-client-id");
  const headerSecret =
    req.headers.get("x-client-secret") ??
    req.headers.get("x-mcp-client-secret");
  if (headerId && headerSecret) {
    return { clientId: headerId.trim(), clientSecret: headerSecret.trim() };
  }

  const auth = req.headers.get("authorization") ?? "";

  // 2. Authorization: Basic base64(clientId:clientSecret)
  if (auth.startsWith("Basic ")) {
    try {
      const decoded = Buffer.from(auth.slice(6).trim(), "base64").toString(
        "utf8"
      );
      const colonIdx = decoded.indexOf(":");
      if (colonIdx > 0) {
        return {
          clientId: decoded.slice(0, colonIdx).trim(),
          clientSecret: decoded.slice(colonIdx + 1).trim(),
        };
      }
    } catch {
      return null;
    }
  }

  // 3. Authorization: Bearer <clientId>:<clientSecret>
  if (auth.startsWith("Bearer ")) {
    const token = auth.slice(7).trim();
    const colonIdx = token.indexOf(":");
    if (colonIdx > 0) {
      return {
        clientId: token.slice(0, colonIdx).trim(),
        clientSecret: token.slice(colonIdx + 1).trim(),
      };
    }
  }

  return null;
}

/**
 * Direct MCP authentication middleware using Client ID & Client Secret.
 * No separate OAuth token endpoint required.
 */
export async function verifyMcpDirectAuth(
  req: NextRequest
): Promise<{ valid: boolean; clientId?: string; reason?: string }> {
  const creds = extractClientCredentials(req);
  if (!creds || !creds.clientId || !creds.clientSecret) {
    return {
      valid: false,
      reason:
        "Missing MCP credentials. Pass Basic auth, Bearer id:secret, or X-Client-Id & X-Client-Secret headers.",
    };
  }

  await connectToDatabase();
  const client = await McpClientModel.findOne({
    clientId: String(creds.clientId),
  })
    .select("+secretHash")
    .exec();

  if (!client || client.isRevoked) {
    return {
      valid: false,
      reason: client?.isRevoked
        ? "Client credentials have been revoked"
        : "Invalid Client ID",
    };
  }

  if (!verifyClientSecret(creds.clientSecret, client.secretHash)) {
    return { valid: false, reason: "Invalid Client Secret" };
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
    });
  } catch {
    // Never fail primary request on audit log write
  }
}
