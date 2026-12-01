import { NextResponse, type NextRequest } from "next/server";
import { requireWorkspaceAuth } from "@/lib/auth";
import { AppError, handleApiError } from "@/lib/errors";
import { bulkWriteLimiter } from "@/lib/rate-limiter";
import { getClientRateLimitKey } from "@/lib/request-meta";
import {
  BulkCommitPayloadSchema,
  BulkUndoPayloadSchema,
  MAX_BULK_BYTES,
} from "@/lib/validation";
import { bulkImportService } from "@/services/container";

export async function POST(req: NextRequest): Promise<NextResponse> {
  try {
    await requireWorkspaceAuth();

    const rate = bulkWriteLimiter.consume(
      getClientRateLimitKey(req, "bulk-write")
    );
    if (!rate.allowed) {
      return NextResponse.json(
        {
          error: `Bulk write limit reached (max 20/min). Retry in ${rate.retryAfterSeconds}s.`,
        },
        {
          status: 429,
          headers: { "Retry-After": String(rate.retryAfterSeconds) },
        }
      );
    }

    const contentLength = req.headers.get("content-length");
    if (contentLength && Number(contentLength) > MAX_BULK_BYTES) {
      throw new AppError("Payload exceeds 512 KB limit", 413);
    }

    const rawText = await req.text();
    if (Buffer.byteLength(rawText, "utf8") > MAX_BULK_BYTES) {
      throw new AppError("Payload exceeds 512 KB limit", 413);
    }

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(rawText);
    } catch {
      throw new AppError("Malformed JSON payload", 400);
    }

    const { items } = BulkCommitPayloadSchema.parse(parsedJson);
    const result = await bulkImportService.importBatch(items);

    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(req: NextRequest): Promise<NextResponse> {
  try {
    await requireWorkspaceAuth();

    const rate = bulkWriteLimiter.consume(
      getClientRateLimitKey(req, "bulk-undo")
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
    const { batchId } = BulkUndoPayloadSchema.parse(body);
    const result = await bulkImportService.undoBatch(batchId);

    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    return handleApiError(error);
  }
}
