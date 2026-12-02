import { NextResponse } from "next/server";
import { requireWorkspaceAuth } from "@/lib/auth";
import { handleApiError } from "@/lib/errors";
import { transactionService } from "@/services/container";

export async function POST(): Promise<NextResponse> {
  try {
    await requireWorkspaceAuth();
    const result = await transactionService.deduplicateEntries();
    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    return handleApiError(error);
  }
}
