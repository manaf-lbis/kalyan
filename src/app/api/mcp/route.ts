import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { recordMcpLog, verifyMcpBearerToken } from "@/lib/mcp-auth";
import {
  SearchQuerySchema,
  TransactionInputSchema,
  TransactionUpdateSchema,
} from "@/lib/validation";
import { exportService, transactionService } from "@/services/container";

const MCP_TOOLS = [
  {
    name: "search_ledger",
    description:
      "Search Gift Box (Choonad) kalyana kuri entries with advanced typo-tolerant fuzzy & phonetic matching across name, address (veettuperu), remarks, bookNumber, and pageNumber.",
    inputSchema: {
      type: "object",
      properties: {
        q: { type: "string", description: "Fuzzy search query (name, place, remarks, or amount)" },
        bookNumber: { type: "integer", enum: [1, 2], description: "Optional book filter (1 or 2)" },
        pageNumber: { type: "integer", minimum: 1, description: "Optional notebook page number" },
        returned: { type: "string", enum: ["all", "true", "false"], default: "all" },
        limit: { type: "integer", minimum: 1, maximum: 200, default: 25 },
        skip: { type: "integer", minimum: 0, default: 0 },
      },
    },
  },
  {
    name: "get_ledger_stats",
    description:
      "Get overall Gift Box KPI summary: totalReceivedAmount, totalCount, returnedAmount, returnedCount, pendingAmount, and pendingCount.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "add_ledger_entry",
    description: "Create a new gift transaction entry in Gift Box.",
    inputSchema: {
      type: "object",
      required: ["name", "amount", "pageNumber"],
      properties: {
        name: { type: "string", maxLength: 120 },
        address: { type: "string", maxLength: 200, default: "" },
        amount: { type: "number", minimum: 0 },
        bookNumber: { type: "integer", enum: [1, 2], default: 1 },
        pageNumber: { type: "integer", minimum: 1 },
        remarks: { type: "string", maxLength: 300, default: "" },
        returned: { type: "boolean", default: false },
        returnedAmount: { type: "number", minimum: 0, default: 0 },
      },
    },
  },
  {
    name: "update_ledger_entry",
    description:
      "Update an existing transaction entry (e.g., mark returned=true with returnedAmount and remarks).",
    inputSchema: {
      type: "object",
      required: ["id"],
      properties: {
        id: { type: "string", description: "Transaction ID" },
        name: { type: "string", maxLength: 120 },
        address: { type: "string", maxLength: 200 },
        amount: { type: "number", minimum: 0 },
        bookNumber: { type: "integer", enum: [1, 2] },
        pageNumber: { type: "integer", minimum: 1 },
        remarks: { type: "string", maxLength: 300 },
        returned: { type: "boolean" },
        returnedAmount: { type: "number", minimum: 0 },
      },
    },
  },
  {
    name: "soft_delete_ledger_entry",
    description: "Soft-delete a transaction entry by ID (marks isDeleted=true).",
    inputSchema: {
      type: "object",
      required: ["id"],
      properties: {
        id: { type: "string", description: "Transaction ID to soft-delete" },
      },
    },
  },
  {
    name: "export_ledger_json",
    description: "Export all active (non-deleted) Gift Box ledger entries as JSON.",
    inputSchema: { type: "object", properties: {} },
  },
];

const IdPayloadSchema = z.strictObject({
  id: z.string().trim().min(1).max(64),
});

const UpdateWithIdSchema = TransactionUpdateSchema.and(
  z.object({ id: z.string().trim().min(1).max(64) })
);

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

export async function GET(req: NextRequest): Promise<NextResponse> {
  const origin = req.nextUrl.origin;
  return NextResponse.json({
    name: "gift-box-choonad-mcp",
    version: "1.0.0",
    protocol: "MCP JSON-RPC 2.0 over HTTP",
    endpoint: `${origin}/api/mcp`,
    oauthTokenEndpoint: `${origin}/api/oauth/token`,
    tools: MCP_TOOLS.map((t) => t.name),
  });
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";

  const auth = await verifyMcpBearerToken(req.headers.get("authorization"));
  if (!auth.valid) {
    await recordMcpLog({
      event: "token_denied",
      status: "denied",
      detail: auth.reason ?? "Unauthorized MCP request",
      ip,
    });
    return NextResponse.json(
      { jsonrpc: "2.0", id: null, error: { code: -32001, message: auth.reason ?? "Unauthorized" } },
      {
        status: 401,
        headers: { "WWW-Authenticate": 'Bearer realm="gift-box-mcp"' },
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
        protocolVersion: "2024-11-05",
        capabilities: { tools: {} },
        serverInfo: { name: "gift-box-choonad-mcp", version: "1.0.0" },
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
        const parsed = SearchQuerySchema.parse(args);
        resultData = await transactionService.listTransactions(parsed);
      } else if (toolName === "get_ledger_stats") {
        resultData = await transactionService.getSummary();
      } else if (toolName === "add_ledger_entry") {
        const parsed = TransactionInputSchema.parse(args);
        resultData = await transactionService.createTransaction(parsed);
      } else if (toolName === "update_ledger_entry") {
        const parsed = UpdateWithIdSchema.parse(args);
        const { id, ...patch } = parsed;
        resultData = await transactionService.updateTransaction(id, patch);
      } else if (toolName === "soft_delete_ledger_entry") {
        const { id } = IdPayloadSchema.parse(args);
        await transactionService.deleteTransaction(id);
        resultData = { deleted: true, id };
      } else if (toolName === "export_ledger_json") {
        const jsonStr = await exportService.exportAsJson();
        resultData = JSON.parse(jsonStr) as unknown;
      } else {
        await recordMcpLog({
          event: "tool_error",
          toolName,
          status: "error",
          detail: `Unknown tool: ${toolName}`,
          ip,
        });
        return jsonRpcError(rpcId, -32601, `Unknown tool: ${toolName}`);
      }

      await recordMcpLog({
        event: "tool_call",
        toolName,
        status: "success",
        detail: `Executed ${toolName}`,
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
