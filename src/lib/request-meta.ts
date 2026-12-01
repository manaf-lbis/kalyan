import type { NextRequest } from "next/server";

export function getClientRateLimitKey(req: NextRequest, scope: string): string {
  const forwarded = req.headers.get("x-forwarded-for");
  const ip = forwarded?.split(",")[0]?.trim() || "local";
  return `${scope}:${ip}`;
}
