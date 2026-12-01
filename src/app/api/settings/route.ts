import { NextResponse, type NextRequest } from "next/server";
import { requireWorkspaceAuth } from "@/lib/auth";
import { handleApiError } from "@/lib/errors";
import { writeLimiter } from "@/lib/rate-limiter";
import { getClientRateLimitKey } from "@/lib/request-meta";
import { SettingsSchema } from "@/lib/validation";
import { settingsRepository } from "@/services/container";

export async function GET(): Promise<NextResponse> {
  try {
    await requireWorkspaceAuth();
    const settings = await settingsRepository.getSettings();
    return NextResponse.json({ settings }, { status: 200 });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PUT(req: NextRequest): Promise<NextResponse> {
  try {
    await requireWorkspaceAuth();

    const rate = writeLimiter.consume(
      getClientRateLimitKey(req, "settings-save")
    );
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Rate limit exceeded" },
        { status: 429 }
      );
    }

    const body: unknown = await req.json();
    const parsed = SettingsSchema.parse(body);
    const saved = await settingsRepository.saveSettings(parsed);
    return NextResponse.json({ settings: saved }, { status: 200 });
  } catch (error) {
    return handleApiError(error);
  }
}
