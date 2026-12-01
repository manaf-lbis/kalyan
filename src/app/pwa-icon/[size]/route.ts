import type { NextRequest } from "next/server";
import { renderGiftBoxIcon } from "@/lib/pwa-icon";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ size: string }> }
) {
  const { size: rawSize } = await context.params;
  const dim = rawSize === "512" ? 512 : 192;
  return renderGiftBoxIcon(dim);
}
