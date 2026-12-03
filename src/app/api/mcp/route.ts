import { NextResponse, type NextRequest } from "next/server";
import { recordMcpLog, verifyMcpBearerToken } from "@/lib/mcp-auth";
import { McpSearchSchema } from "@/lib/validation";
import { exportService, transactionService } from "@/services/container";
import type { TransactionDTO } from "@/types/ledger";

const READ_ONLY_ANNOTATIONS = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
};

const MCP_TOOLS = [
  {
    name: "search_ledger",
    description:
      "Search Gift Box (Choonad) kalyana kuri entries (read-only) using the advanced Google-style ranking algorithm. Supports passing multiple name/address format variants in `queries` at the same time (e.g. ['shihab perumpazhath', 'shihab, perumpazhath', 'sihab perumpazhat']) or a single `q` string, merging & deduplicating results by highest matchScore.",
    annotations: READ_ONLY_ANNOTATIONS,
    inputSchema: {
      type: "object",
      properties: {
        q: {
          type: "string",
          description: "Single fuzzy/phonetic search query (name, place, remarks, or amount)",
        },
        queries: {
          type: "array",
          items: { type: "string" },
          maxItems: 10,
          description:
            "Multiple search variants to run simultaneously and merge (e.g. different spellings or formats like 'shihab perumpazhath' and 'shihab , perumpazhath')",
        },
        bookNumber: {
          type: "integer",
          enum: [1, 2],
          description: "Optional book filter (1 or 2)",
        },
        pageNumber: {
          type: "integer",
          minimum: 1,
          description: "Optional notebook page number",
        },
        returned: {
          type: "string",
          enum: ["all", "true", "false"],
          default: "all",
        },
        sort: {
          type: "string",
          enum: [
            "relevance",
            "page",
            "amount-desc",
            "amount-asc",
            "name-asc",
            "name-desc",
            "recent",
          ],
          default: "relevance",
          description: "Sort order (defaults to relevance when searching)",
        },
        limit: { type: "integer", minimum: 1, maximum: 200, default: 50 },
        skip: { type: "integer", minimum: 0, default: 0 },
      },
    },
  },
  {
    name: "get_ledger_stats",
    description:
      "Get overall Gift Box KPI summary (read-only): totalReceivedAmount, totalCount, returnedAmount, returnedCount, pendingAmount, and pendingCount.",
    annotations: READ_ONLY_ANNOTATIONS,
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "export_ledger_json",
    description:
      "Fetch all active (non-deleted) Gift Box ledger entries as JSON (read-only).",
    annotations: READ_ONLY_ANNOTATIONS,
    inputSchema: { type: "object", properties: {} },
  },
];

function jsonRpcError(
  id: string | number | null,
  code: number,
  message: string,
  status = 200
): NextResponse {
  return NextResponse.json(
    { jsonrpc: "2.0", id, error: { code, message } },
    { status }
  );
}

export async function OPTIONS(): Promise<NextResponse> {
  return new NextResponse(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
    },
  });
}

export async function GET(req: NextRequest): Promise<NextResponse> {
  const origin = req.nextUrl.origin;
  return NextResponse.json({
    name: "gift-box-choonad-mcp",
    version: "1.0.0",
    mode: "read-only",
    protocol: "MCP JSON-RPC 2.0 over HTTP",
    endpoint: `${origin}/api/mcp`,
    oauthProtectedResource: `${origin}/.well-known/oauth-protected-resource`,
    tools: MCP_TOOLS.map((t) => t.name),
  });
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const origin = req.nextUrl.origin;

  const auth = await verifyMcpBearerToken(req.headers.get("authorization"));
  if (!auth.valid) {
    await recordMcpLog({
      event: "token_denied",
      status: "denied",
      detail: auth.reason ?? "Unauthorized MCP request",
      ip,
    });
    return NextResponse.json(
      {
        jsonrpc: "2.0",
        id: null,
        error: { code: -32001, message: auth.reason ?? "Unauthorized" },
      },
      {
        status: 401,
        headers: {
          "WWW-Authenticate": `Bearer resource_metadata="${origin}/.well-known/oauth-protected-resource"`,
          "Access-Control-Allow-Origin": "*",
        },
      }
    );
  }

  let body: {
    jsonrpc?: string;
    id?: string | number | null;
    method?: string;
    params?: Record<string, unknown>;
  };

  try {
    body = (await req.json()) as typeof body;
  } catch {
    return jsonRpcError(null, -32700, "Parse error: invalid JSON", 400);
  }

  const rpcId = body.id ?? null;
  const method = body.method ?? "";

  if (method === "initialize") {
    return NextResponse.json({
      jsonrpc: "2.0",
      id: rpcId,
      result: {
        protocolVersion: "2025-03-26",
        capabilities: { tools: {} },
        serverInfo: { name: "gift-box-choonad-mcp", version: "1.0.0" },
        instructions:
          "Read-only Gift Box (Choonad) ledger MCP server. Prefer a single search_ledger call with `queries` array for multiple name/address variants, or export_ledger_json to fetch all entries in one call.",
      },
    });
  }

  if (method === "notifications/initialized") {
    return new NextResponse(null, { status: 202 });
  }

  if (method === "ping") {
    return NextResponse.json({ jsonrpc: "2.0", id: rpcId, result: {} });
  }

  if (method === "tools/list") {
    return NextResponse.json({
      jsonrpc: "2.0",
      id: rpcId,
      result: { tools: MCP_TOOLS },
    });
  }

  if (method === "tools/call") {
    const toolName = String(body.params?.name ?? "");
    const args = (body.params?.arguments ?? {}) as Record<string, unknown>;

    try {
      let resultData: unknown;

      if (toolName === "search_ledger") {
        const parsed = McpSearchSchema.parse(args);
        const queryList = Array.from(
          new Set(
            [
              ...(parsed.queries ?? []),
              ...(parsed.q ? [parsed.q] : []),
            ]
              .map((s) => s.trim())
              .filter(Boolean)
          )
        );

        if (queryList.length <= 1) {
          resultData = await transactionService.listTransactions({
            ...parsed,
            q: queryList[0] ?? "",
          });
        } else {
          const batchResults = await Promise.all(
            queryList.map((queryStr) =>
              transactionService.listTransactions({
                ...parsed,
                q: queryStr,
                skip: 0,
                limit: 100,
              })
            )
          );

          const mergedMap = new Map<string, TransactionDTO>();
          for (const res of batchResults) {
            for (const item of res.items) {
              const existing = mergedMap.get(item.id);
              if (
                !existing ||
                (item.matchScore ?? 0) > (existing.matchScore ?? 0)
              ) {
                mergedMap.set(item.id, item);
              }
            }
          }

          const merged = Array.from(mergedMap.values()).sort(
            (a, b) => (b.matchScore ?? 0) - (a.matchScore ?? 0)
          );

          resultData = {
            items: merged.slice(parsed.skip, parsed.skip + parsed.limit),
            totalMatching: merged.length,
            queriesExecuted: queryList,
            kpi: batchResults[0]?.kpi,
          };
        }
      } else if (toolName === "get_ledger_stats") {
        resultData = await transactionService.getSummary();
      } else if (toolName === "export_ledger_json") {
        const jsonStr = await exportService.exportAsJson();
        resultData = JSON.parse(jsonStr) as unknown;
      } else {
        await recordMcpLog({
          event: "tool_error",
          toolName,
          status: "error",
          detail: `Blocked or unknown tool (read-only server): ${toolName}`,
          ip,
        });
        return jsonRpcError(
          rpcId,
          -32601,
          `Unknown or disallowed tool (read-only MCP server): ${toolName}`
        );
      }

      await recordMcpLog({
        event: "tool_call",
        toolName,
        status: "success",
        detail: `Fetched via ${toolName}`,
        ip,
      });

      return NextResponse.json({
        jsonrpc: "2.0",
        id: rpcId,
        result: {
          content: [{ type: "text", text: JSON.stringify(resultData, null, 2) }],
        },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Tool execution failed";
      await recordMcpLog({
        event: "tool_error",
        toolName,
        status: "error",
        detail: msg,
        ip,
      });
      return NextResponse.json({
        jsonrpc: "2.0",
        id: rpcId,
        result: {
          isError: true,
          content: [{ type: "text", text: msg }],
        },
      });
    }
  }

  return jsonRpcError(rpcId, -32601, `Method not found: ${method}`);
}
