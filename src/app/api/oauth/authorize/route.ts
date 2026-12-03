import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import {
  createSignedAccessToken,
  isWorkspaceAuthenticated,
  setAccessTokenCookie,
  verifyQuickUnlockPin,
} from "@/lib/auth";
import { connectToDatabase } from "@/lib/db";
import { handleApiError } from "@/lib/errors";
import { recordMcpLog, signOAuthAuthCode } from "@/lib/mcp-auth";
import { pinAttemptLimiter } from "@/lib/rate-limiter";
import { getClientRateLimitKey } from "@/lib/request-meta";
import { McpClientModel } from "@/models/McpClient";

const AuthorizeSchema = z.strictObject({
  clientId: z.string().trim().min(1).max(80),
  redirectUri: z.string().url().max(500),
  state: z.string().max(500).optional().default(""),
  codeChallenge: z.string().max(200).optional().default(""),
  codeChallengeMethod: z.string().max(16).optional().default("S256"),
  pin: z.string().optional(),
});

export async function POST(req: NextRequest): Promise<NextResponse> {
  try {
    const ip =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";

    const body: unknown = await req.json();
    const parsed = AuthorizeSchema.parse(body);

    const alreadyAuthed = await isWorkspaceAuthenticated();
    if (!alreadyAuthed) {
      const rate = pinAttemptLimiter.consume(
        getClientRateLimitKey(req, "oauth-pin")
      );
      if (!rate.allowed) {
        return NextResponse.json(
          { error: `Too many PIN attempts. Retry in ${rate.retryAfterSeconds}s.` },
          { status: 429 }
        );
      }

      if (!parsed.pin || !/^\d{6}$/.test(parsed.pin) || !verifyQuickUnlockPin(parsed.pin)) {
        return NextResponse.json(
          { error: "Invalid 6-digit workspace PIN" },
          { status: 401 }
        );
      }

      const sessionToken = createSignedAccessToken();
      await setAccessTokenCookie(sessionToken);
    }

    await connectToDatabase();
    const client = await McpClientModel.findOne({
      clientId: String(parsed.clientId),
    })
      .lean()
      .exec();

    if (!client || client.isRevoked) {
      return NextResponse.json(
        { error: "Invalid or revoked MCP Client ID" },
        { status: 403 }
      );
    }

    const code = signOAuthAuthCode({
      clientId: client.clientId,
      redirectUri: parsed.redirectUri,
      codeChallenge: parsed.codeChallenge || undefined,
      codeChallengeMethod: parsed.codeChallengeMethod || "S256",
    });

    const redirectUrl = new URL(parsed.redirectUri);
    redirectUrl.searchParams.set("code", code);
    if (parsed.state) {
      redirectUrl.searchParams.set("state", parsed.state);
    }

    await recordMcpLog({
      event: "token_issued",
      status: "success",
      detail: "User authorized OAuth connection",
      ip,
    });

    return NextResponse.json(
      { redirectTo: redirectUrl.toString() },
      { status: 200 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
