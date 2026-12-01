import { NextResponse, type NextRequest } from "next/server";
import { requireWorkspaceAuth } from "@/lib/auth";
import { AppError, handleApiError } from "@/lib/errors";
import { writeLimiter } from "@/lib/rate-limiter";
import { getClientRateLimitKey } from "@/lib/request-meta";
import {
  BulkDraftPatchSchema,
  BulkDraftReplaceSchema,
  MAX_BULK_BYTES,
} from "@/lib/validation";
import { bulkDraftRepository } from "@/services/container";

export async function GET(): Promise<NextResponse> {
  try {
    await requireWorkspaceAuth();
    const draft = await bulkDraftRepository.getDraft();
    return NextResponse.json({ draft }, { status: 200 });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PUT(req: NextRequest): Promise<NextResponse> {
  try {
    await requireWorkspaceAuth();

    const rate = writeLimiter.consume(
      getClientRateLimitKey(req, "bulk-draft-put")
    );
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Rate limit exceeded. Please wait a moment." },
        {
          status: 429,
          headers: { "Retry-After": String(rate.retryAfterSeconds) },
        }
      );
    }

    const rawText = await req.text();
    if (Buffer.byteLength(rawText, "utf8") > MAX_BULK_BYTES) {
      throw new AppError("Draft payload exceeds 512 KB limit", 413);
    }

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(rawText);
    } catch {
      throw new AppError("Malformed JSON payload", 400);
    }

    const input = BulkDraftReplaceSchema.parse(parsedJson);
    const draft = await bulkDraftRepository.replaceDraft(input);
    return NextResponse.json({ draft }, { status: 200 });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(req: NextRequest): Promise<NextResponse> {
  try {
    await requireWorkspaceAuth();

    const rate = writeLimiter.consume(
      getClientRateLimitKey(req, "bulk-draft-patch")
    );
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Rate limit exceeded. Please wait a moment." },
        {
          status: 429,
          headers: { "Retry-After": String(rate.retryAfterSeconds) },
        }
      );
    }

    const body: unknown = await req.json();
    const patch = BulkDraftPatchSchema.parse(body);
    const result = await bulkDraftRepository.patchDraft(patch);
    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(): Promise<NextResponse> {
  try {
    await requireWorkspaceAuth();
    await bulkDraftRepository.clearDraft();
    return NextResponse.json({ cleared: true }, { status: 200 });
  } catch (error) {
    return handleApiError(error);
  }
}
