import { NextResponse, type NextRequest } from "next/server";
import {
  createSignedAccessToken,
  setAccessTokenCookie,
  verifyWorkspaceKey,
} from "@/lib/auth";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ key: string }> }
): Promise<NextResponse> {
  const { key } = await context.params;

  if (!key || !verifyWorkspaceKey(key)) {
    return NextResponse.json(
      { error: "Invalid workspace access key." },
      { status: 403 }
    );
  }

  const token = createSignedAccessToken();
  await setAccessTokenCookie(token);

  return NextResponse.redirect(new URL("/", req.url));
}
