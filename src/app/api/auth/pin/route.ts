import { NextResponse, type NextRequest } from "next/server";
import {
  clearAccessTokenCookie,
  createSignedAccessToken,
  setAccessTokenCookie,
  verifyQuickUnlockPin,
} from "@/lib/auth";
import { AppError, handleApiError } from "@/lib/errors";
import { pinAttemptLimiter } from "@/lib/rate-limiter";
import { getClientRateLimitKey } from "@/lib/request-meta";
import { PinVerifySchema } from "@/lib/validation";

export async function POST(req: NextRequest): Promise<NextResponse> {
  try {
    const rate = pinAttemptLimiter.consume(
      getClientRateLimitKey(req, "pin-unlock")
    );
    if (!rate.allowed) {
      return NextResponse.json(
        {
          error: `Too many PIN attempts. Try again in ${rate.retryAfterSeconds}s.`,
        },
        {
          status: 429,
          headers: { "Retry-After": String(rate.retryAfterSeconds) },
        }
      );
    }

    const body: unknown = await req.json();
    const { pin } = PinVerifySchema.parse(body);

    if (!verifyQuickUnlockPin(pin)) {
      throw new AppError("Incorrect 6-digit PIN", 401);
    }

    const token = createSignedAccessToken();
    await setAccessTokenCookie(token);

    return NextResponse.json({ unlocked: true }, { status: 200 });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(): Promise<NextResponse> {
  try {
    await clearAccessTokenCookie();
    return NextResponse.json({ unlocked: false }, { status: 200 });
  } catch (error) {
    return handleApiError(error);
  }
}
