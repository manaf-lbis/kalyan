import { NextResponse, type NextRequest } from "next/server";
import { connectToDatabase } from "@/lib/db";
import {
  recordMcpLog,
  signOAuthAccessToken,
  verifyClientSecret,
} from "@/lib/mcp-auth";
import { pinAttemptLimiter } from "@/lib/rate-limiter";
import { getClientRateLimitKey } from "@/lib/request-meta";
import { McpClientModel } from "@/models/McpClient";

function parseBasicAuth(
  header: string | null
): { clientId: string; clientSecret: string } | null {
  if (!header || !header.startsWith("Basic ")) return null;
  try {
    const decoded = Buffer.from(header.slice(6).trim(), "base64").toString(
      "utf8"
    );
    const colonIdx = decoded.indexOf(":");
    if (colonIdx <= 0) return null;
    return {
      clientId: decoded.slice(0, colonIdx),
      clientSecret: decoded.slice(colonIdx + 1),
    };
  } catch {
    return null;
  }
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";

  const rate = pinAttemptLimiter.consume(
    getClientRateLimitKey(req, "oauth-token")
  );
  if (!rate.allowed) {
    return NextResponse.json(
      {
        error: "rate_limit_exceeded",
        error_description: `Too many token requests. Retry in ${rate.retryAfterSeconds}s.`,
      },
      {
        status: 429,
        headers: { "Retry-After": String(rate.retryAfterSeconds) },
      }
    );
  }

  let grantType = "";
  let clientId = "";
  let clientSecret = "";

  const basic = parseBasicAuth(req.headers.get("authorization"));
  if (basic) {
    clientId = basic.clientId;
    clientSecret = basic.clientSecret;
  }

  const contentType = req.headers.get("content-type") ?? "";
  try {
    if (contentType.includes("application/x-www-form-urlencoded")) {
      const form = new URLSearchParams(await req.text());
      grantType = form.get("grant_type") ?? "";
      if (!clientId) clientId = form.get("client_id") ?? "";
      if (!clientSecret) clientSecret = form.get("client_secret") ?? "";
    } else {
      const body = (await req.json()) as Record<string, unknown>;
      grantType = typeof body.grant_type === "string" ? body.grant_type : "";
      if (!clientId && typeof body.client_id === "string") {
        clientId = body.client_id;
      }
      if (!clientSecret && typeof body.client_secret === "string") {
        clientSecret = body.client_secret;
      }
    }
  } catch {
    return NextResponse.json(
      { error: "invalid_request", error_description: "Malformed request body" },
      { status: 400 }
    );
  }

  if (grantType !== "client_credentials") {
    return NextResponse.json(
      {
        error: "unsupported_grant_type",
        error_description: "Only client_credentials grant_type is supported",
      },
      { status: 400 }
    );
  }

  if (!clientId || !clientSecret) {
    await recordMcpLog({
      event: "token_denied",
      status: "denied",
      detail: "Missing client_id or client_secret",
      ip,
    });
    return NextResponse.json(
      {
        error: "invalid_client",
        error_description: "Missing client_id or client_secret",
      },
      { status: 401 }
    );
  }

  await connectToDatabase();
  const client = await McpClientModel.findOne({ clientId: String(clientId) })
    .select("+secretHash")
    .exec();

  if (!client || client.isRevoked) {
    await recordMcpLog({
      event: "token_denied",
      status: "denied",
      detail: client?.isRevoked
        ? "Client credentials have been revoked"
        : "Unknown client_id",
      ip,
    });
    return NextResponse.json(
      {
        error: "invalid_client",
        error_description: "Invalid or revoked client credentials",
      },
      { status: 401 }
    );
  }

  if (!verifyClientSecret(clientSecret, client.secretHash)) {
    await recordMcpLog({
      event: "token_denied",
      status: "denied",
      detail: "Invalid client_secret",
      ip,
    });
    return NextResponse.json(
      {
        error: "invalid_client",
        error_description: "Invalid client credentials",
      },
      { status: 401 }
    );
  }

  const { accessToken, expiresIn } = signOAuthAccessToken(client.clientId);

  await recordMcpLog({
    event: "token_issued",
    status: "success",
    detail: `Issued OAuth Bearer token (${expiresIn}s TTL)`,
    ip,
  });

  return NextResponse.json(
    {
      access_token: accessToken,
      token_type: "Bearer",
      expires_in: expiresIn,
      scope: "mcp:read mcp:write",
    },
    {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    }
  );
}
