import { NextResponse, type NextRequest } from "next/server";
import { requireWorkspaceAuth } from "@/lib/auth";
import { handleApiError } from "@/lib/errors";
import { writeLimiter } from "@/lib/rate-limiter";
import { getClientRateLimitKey } from "@/lib/request-meta";
import { SearchQuerySchema, TransactionInputSchema } from "@/lib/validation";
import { transactionService } from "@/services/container";

export async function GET(req: NextRequest): Promise<NextResponse> {
  try {
    await requireWorkspaceAuth();

    const sp = req.nextUrl.searchParams;
    const rawParams = {
      q: sp.get("q") ?? "",
      bookNumber: sp.get("bookNumber") ?? undefined,
      pageNumber: sp.get("pageNumber") ?? undefined,
      returned: sp.get("returned") ?? "all",
      sort: sp.get("sort") ?? "relevance",
      limit: sp.get("limit") ?? 50,
      skip: sp.get("skip") ?? 0,
    };

    const parsed = SearchQuerySchema.parse(rawParams);
    const result = await transactionService.listTransactions(parsed);

    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  try {
    await requireWorkspaceAuth();

    const rate = writeLimiter.consume(
      getClientRateLimitKey(req, "tx-create")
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
    const input = TransactionInputSchema.parse(body);
    const created = await transactionService.createTransaction(input);

    return NextResponse.json({ transaction: created }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
