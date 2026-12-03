import { NextResponse, type NextRequest } from "next/server";
import { connectToDatabase } from "@/lib/db";
import {
  recordMcpLog,
  signOAuthTokens,
  verifyClientSecret,
  verifyOAuthAuthCode,
  verifyOAuthRefreshToken,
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
  let code = "";
  let redirectUri = "";
  let codeVerifier = "";
  let refreshToken = "";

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
      code = form.get("code") ?? "";
      redirectUri = form.get("redirect_uri") ?? "";
      codeVerifier = form.get("code_verifier") ?? "";
      refreshToken = form.get("refresh_token") ?? "";
    } else {
      const body = (await req.json()) as Record<string, unknown>;
      grantType = typeof body.grant_type === "string" ? body.grant_type : "";
      if (!clientId && typeof body.client_id === "string") {
        clientId = body.client_id;
      }
      if (!clientSecret && typeof body.client_secret === "string") {
        clientSecret = body.client_secret;
      }
      if (typeof body.code === "string") code = body.code;
      if (typeof body.redirect_uri === "string") redirectUri = body.redirect_uri;
      if (typeof body.code_verifier === "string") {
        codeVerifier = body.code_verifier;
      }
      if (typeof body.refresh_token === "string") {
        refreshToken = body.refresh_token;
      }
    }
  } catch {
    return NextResponse.json(
      { error: "invalid_request", error_description: "Malformed request body" },
      { status: 400 }
    );
  }

  if (
    grantType !== "authorization_code" &&
    grantType !== "refresh_token" &&
    grantType !== "client_credentials"
  ) {
    return NextResponse.json(
      {
        error: "unsupported_grant_type",
        error_description:
          "Supported grants: authorization_code, refresh_token, client_credentials",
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

  if (!client || client.isRevoked || !verifyClientSecret(clientSecret, client.secretHash)) {
    await recordMcpLog({
      event: "token_denied",
      status: "denied",
      detail: "Invalid or revoked client credentials",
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

  if (grantType === "authorization_code") {
    const check = verifyOAuthAuthCode(code, {
      clientId: client.clientId,
      redirectUri: redirectUri || undefined,
      codeVerifier: codeVerifier || undefined,
    });
    if (!check.valid) {
      await recordMcpLog({
        event: "token_denied",
        status: "denied",
        detail: check.reason ?? "Invalid authorization code",
        ip,
      });
      return NextResponse.json(
        {
          error: "invalid_grant",
          error_description: check.reason ?? "Invalid authorization code",
        },
        { status: 400 }
      );
    }
  } else if (grantType === "refresh_token") {
    if (!refreshToken || !verifyOAuthRefreshToken(refreshToken, client.clientId)) {
      await recordMcpLog({
        event: "token_denied",
        status: "denied",
        detail: "Invalid or expired refresh_token",
        ip,
      });
      return NextResponse.json(
        {
          error: "invalid_grant",
          error_description: "Invalid or expired refresh_token",
        },
        { status: 400 }
      );
    }
  }

  const tokens = signOAuthTokens(client.clientId);

  await recordMcpLog({
    event: "token_issued",
    status: "success",
    detail: `Issued OAuth Bearer token via ${grantType}`,
    ip,
  });

  return NextResponse.json(
    {
      access_token: tokens.accessToken,
      token_type: "Bearer",
      expires_in: tokens.expiresIn,
      refresh_token: tokens.refreshToken,
      scope: "mcp:read",
    },
    {
      status: 200,
      headers: {
        "Cache-Control": "no-store",
        "Access-Control-Allow-Origin": "*",
      },
    }
  );
}
