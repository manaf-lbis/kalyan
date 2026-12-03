import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireWorkspaceAuth } from "@/lib/auth";
import { handleApiError } from "@/lib/errors";
import { transactionService } from "@/services/container";

const DedupePostSchema = z.strictObject({
  ids: z.array(z.string().trim().min(1).max(64)).max(500).optional(),
});

export async function GET(): Promise<NextResponse> {
  try {
    await requireWorkspaceAuth();
    const groups = await transactionService.findDuplicates();
    return NextResponse.json({ groups }, { status: 200 });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  try {
    await requireWorkspaceAuth();
    let parsed: { ids?: string[] } = {};
    const text = await req.text();
    if (text.trim().length > 0) {
      parsed = DedupePostSchema.parse(JSON.parse(text));
    }
    const result = await transactionService.softDeleteDuplicates(parsed.ids);
    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    return handleApiError(error);
  }
}
