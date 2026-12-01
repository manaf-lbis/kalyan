import { NextResponse, type NextRequest } from "next/server";
import { requireWorkspaceAuth } from "@/lib/auth";
import { handleApiError } from "@/lib/errors";
import { writeLimiter } from "@/lib/rate-limiter";
import { getClientRateLimitKey } from "@/lib/request-meta";
import { TransactionUpdateSchema } from "@/lib/validation";
import { transactionService } from "@/services/container";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  try {
    await requireWorkspaceAuth();

    const rate = writeLimiter.consume(
      getClientRateLimitKey(req, "tx-update")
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

    const { id } = await context.params;
    const body: unknown = await req.json();
    const input = TransactionUpdateSchema.parse(body);
    const updated = await transactionService.updateTransaction(id, input);

    return NextResponse.json({ transaction: updated }, { status: 200 });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  try {
    await requireWorkspaceAuth();

    const rate = writeLimiter.consume(
      getClientRateLimitKey(req, "tx-delete")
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

    const { id } = await context.params;
    await transactionService.deleteTransaction(id);

    return NextResponse.json({ deleted: true }, { status: 200 });
  } catch (error) {
    return handleApiError(error);
  }
}
