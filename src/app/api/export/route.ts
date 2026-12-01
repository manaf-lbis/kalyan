import { NextResponse, type NextRequest } from "next/server";
import { requireWorkspaceAuth } from "@/lib/auth";
import { handleApiError } from "@/lib/errors";
import { exportService } from "@/services/container";

export async function GET(req: NextRequest): Promise<NextResponse> {
  try {
    await requireWorkspaceAuth();

    const format = req.nextUrl.searchParams.get("format") === "csv" ? "csv" : "json";
    const dateStamp = new Date().toISOString().slice(0, 10);

    if (format === "csv") {
      const csv = await exportService.exportAsCsv();
      return new NextResponse(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="kalyana-kuri-backup-${dateStamp}.csv"`,
          "Cache-Control": "no-store",
        },
      });
    }

    const json = await exportService.exportAsJson();
    return new NextResponse(json, {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="kalyana-kuri-backup-${dateStamp}.json"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
