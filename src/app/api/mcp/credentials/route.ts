import mongoose from "mongoose";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireWorkspaceAuth } from "@/lib/auth";
import { connectToDatabase } from "@/lib/db";
import { handleApiError } from "@/lib/errors";
import { generateMcpCredentials, recordMcpLog } from "@/lib/mcp-auth";
import { McpClientModel } from "@/models/McpClient";
import { McpLogModel } from "@/models/McpLog";

const SINGLETON_KEY = "workspace-default";

const CredentialActionSchema = z.strictObject({
  action: z.enum(["regenerate", "revoke", "clear_logs"]),
});

export async function GET(req: NextRequest): Promise<NextResponse> {
  try {
    await requireWorkspaceAuth();
    await connectToDatabase();

    let client = await McpClientModel.findOne({ key: SINGLETON_KEY })
      .lean()
      .exec();
    let initialPlainSecret: string | null = null;

    if (!client) {
      const creds = generateMcpCredentials();
      const created = await McpClientModel.create({
        key: SINGLETON_KEY,
        clientId: creds.clientId,
        secretHash: creds.secretHash,
        secretPrefix: creds.secretPrefix,
        isRevoked: false,
        revokedAt: null,
        lastUsedAt: null,
      });
      client = created.toObject();
      initialPlainSecret = creds.clientSecret;

      await recordMcpLog({
        event: "client_regenerated",
        status: "success",
        detail: "Provisioned initial MCP OAuth client credentials",
        ip: req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local",
      });
    }

    const logs = await McpLogModel.find({
      isDeleted: mongoose.trusted({ $ne: true }),
    })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean()
      .exec();

    const origin = req.nextUrl.origin;

    return NextResponse.json({
      serverUrl: `${origin}/api/mcp`,
      clientId: client.clientId,
      secretPrefix: client.secretPrefix,
      clientSecretOnce: initialPlainSecret,
      isRevoked: Boolean(client.isRevoked),
      revokedAt: client.revokedAt ? client.revokedAt.toISOString() : null,
      lastUsedAt: client.lastUsedAt ? client.lastUsedAt.toISOString() : null,
      logs: logs.map((l) => ({
        id: String(l._id),
        event: l.event,
        toolName: l.toolName ?? "",
        status: l.status,
        detail: l.detail ?? "",
        ip: l.ip ?? "unknown",
        createdAt: l.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  try {
    await requireWorkspaceAuth();
    await connectToDatabase();

    const ip =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
    const body: unknown = await req.json();
    const { action } = CredentialActionSchema.parse(body);

    if (action === "clear_logs") {
      await McpLogModel.updateMany(
        { isDeleted: mongoose.trusted({ $ne: true }) },
        { $set: { isDeleted: true, deletedAt: new Date() } }
      ).exec();
      return NextResponse.json({ cleared: true }, { status: 200 });
    }

    if (action === "revoke") {
      const updated = await McpClientModel.findOneAndUpdate(
        { key: SINGLETON_KEY },
        { $set: { isRevoked: true, revokedAt: new Date() } },
        { new: true }
      )
        .lean()
        .exec();

      await recordMcpLog({
        event: "client_revoked",
        status: "denied",
        detail: "MCP OAuth client credentials revoked by owner",
        ip,
      });

      return NextResponse.json({
        isRevoked: Boolean(updated?.isRevoked ?? true),
        revokedAt: updated?.revokedAt
          ? updated.revokedAt.toISOString()
          : new Date().toISOString(),
      });
    }

    // Regenerate
    const creds = generateMcpCredentials();
    await McpClientModel.findOneAndUpdate(
      { key: SINGLETON_KEY },
      {
        $set: {
          key: SINGLETON_KEY,
          clientId: creds.clientId,
          secretHash: creds.secretHash,
          secretPrefix: creds.secretPrefix,
          isRevoked: false,
          revokedAt: null,
        },
      },
      { upsert: true, new: true }
    ).exec();

    await recordMcpLog({
      event: "client_regenerated",
      status: "success",
      detail: "Regenerated MCP OAuth Client ID & Secret",
      ip,
    });

    return NextResponse.json({
      clientId: creds.clientId,
      clientSecretOnce: creds.clientSecret,
      secretPrefix: creds.secretPrefix,
      isRevoked: false,
      revokedAt: null,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
