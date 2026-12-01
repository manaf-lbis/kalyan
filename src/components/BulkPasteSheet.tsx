"use client";

import * as React from "react";
import { AlertCircle, Check, Copy, Sparkles, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet } from "@/components/ui/sheet";
import { formatCurrency } from "@/lib/format";
import {
  BulkStagingItemSchema,
  MAX_BULK_BYTES,
  MAX_BULK_RECORDS,
  TransactionInputSchema,
  type LedgerSettings,
  type TransactionInput,
} from "@/lib/validation";
import type { BulkInsertResult } from "@/types/ledger";

const GEMINI_PROMPT = `Translate the attached handwritten Malayalam Kalyana Kuri notebook page into a valid JSON array ONLY (no markdown, no explanation).
Use this exact schema for every row:
[{"name":"","address":"","amount":0,"pageNumber":1,"remarks":"","returned":false}]
Rules:
- Transliterate Malayalam names and house names (veettuperu) cleanly into English.
- "address": house name and place if written, otherwise "".
- "amount": numeric value in INR (0 if only gift/gold and note it in remarks).
- "pageNumber": integer page number shown on the notebook page.
- "remarks": any extra note (gold weight, relation, return status), otherwise "".
- "returned": true if explicitly marked returned/settled, otherwise false.`;

interface StagedRow {
  rowId: string;
  name: string;
  address: string;
  amount: string;
  pageNumber: string;
  remarks: string;
  returned: boolean;
  errors: Partial<Record<"name" | "address" | "amount" | "pageNumber" | "remarks", string>>;
  validData: TransactionInput | null;
}

interface BulkPasteSheetProps {
  open: boolean;
  settings: LedgerSettings;
  onClose: () => void;
  onCommitted: (result: BulkInsertResult) => void;
}

function validateStagedRow(row: Omit<StagedRow, "errors" | "validData">): StagedRow {
  const parsed = TransactionInputSchema.safeParse({
    name: row.name,
    address: row.address,
    amount: row.amount === "" ? -1 : Number(row.amount),
    pageNumber: row.pageNumber === "" ? 0 : Number(row.pageNumber),
    remarks: row.remarks,
    returned: row.returned,
  });

  if (parsed.success) {
    return { ...row, errors: {}, validData: parsed.data };
  }

  const errors: StagedRow["errors"] = {};
  for (const issue of parsed.error.issues) {
    const field = issue.path[0] as keyof StagedRow["errors"] | undefined;
    if (field && !errors[field]) {
      errors[field] = issue.message;
    }
  }
  return { ...row, errors, validData: null };
}

export function BulkPasteSheet({
  open,
  settings,
  onClose,
  onCommitted,
}: BulkPasteSheetProps) {
  const [rawJson, setRawJson] = React.useState("");
  const [defaultPage, setDefaultPage] = React.useState("1");
  const [rows, setRows] = React.useState<StagedRow[]>([]);
  const [parseError, setParseError] = React.useState<string | null>(null);
  const [copied, setCopied] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);

  const handleClose = React.useCallback(() => {
    setParseError(null);
    onClose();
  }, [onClose]);

  const parsePastedJson = React.useCallback(
    (text: string, pageOverrideStr: string) => {
      setRawJson(text);
      setParseError(null);

      const trimmed = text.trim();
      if (!trimmed) {
        setRows([]);
        return;
      }

      // Strip accidental markdown code fences if pasted from Gemini
      const cleaned = trimmed
        .replace(/^```(?:json)?\s*/i, "")
        .replace(/\s*```$/i, "")
        .trim();

      let parsed: unknown;
      try {
        parsed = JSON.parse(cleaned);
      } catch {
        setParseError("Invalid JSON syntax. Paste a JSON array like [{...}]");
        setRows([]);
        return;
      }

      if (!Array.isArray(parsed)) {
        setParseError("JSON root must be an array [...] of entries.");
        setRows([]);
        return;
      }

      if (parsed.length > MAX_BULK_RECORDS) {
        setParseError(
          `Too many records (${parsed.length}). Maximum is ${MAX_BULK_RECORDS} per batch.`
        );
        return;
      }

      const fallbackPage = Math.max(1, parseInt(pageOverrideStr, 10) || 1);

      const staged: StagedRow[] = parsed.map((item, idx) => {
        const rough = BulkStagingItemSchema.safeParse(item);
        const obj = (typeof item === "object" && item !== null ? item : {}) as Record<
          string,
          unknown
        >;
        const resolvedPage =
          rough.success && rough.data.pageNumber !== undefined
            ? String(rough.data.pageNumber)
            : obj.pageNumber !== undefined && obj.pageNumber !== null && obj.pageNumber !== ""
              ? String(obj.pageNumber)
              : String(fallbackPage);

        return validateStagedRow({
          rowId: `row-${idx}-${Date.now()}`,
          name: typeof obj.name === "string" ? obj.name : String(obj.name ?? ""),
          address:
            typeof obj.address === "string"
              ? obj.address
              : String(obj.address ?? ""),
          amount:
            obj.amount !== undefined && obj.amount !== null
              ? String(obj.amount)
              : "",
          pageNumber: resolvedPage,
          remarks:
            typeof obj.remarks === "string"
              ? obj.remarks
              : String(obj.remarks ?? ""),
          returned: Boolean(obj.returned),
        });
      });

      setRows(staged);
    },
    []
  );

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(GEMINI_PROMPT);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setParseError("Clipboard copy failed. Please copy manually.");
    }
  };

  const updateRowField = (
    rowId: string,
    field: "name" | "address" | "amount" | "pageNumber" | "remarks" | "returned",
    value: string | boolean
  ) => {
    setRows((prev) =>
      prev.map((r) => {
        if (r.rowId !== rowId) return r;
        const updated = { ...r, [field]: value };
        return validateStagedRow(updated);
      })
    );
  };

  const removeRow = (rowId: string) => {
    setRows((prev) => prev.filter((r) => r.rowId !== rowId));
  };

  const invalidCount = rows.filter((r) => !r.validData).length;
  const validItems = rows
    .map((r) => r.validData)
    .filter((v): v is TransactionInput => v !== null);
  const batchTotal = validItems.reduce((sum, item) => sum + item.amount, 0);

  const handleCommit = async () => {
    if (rows.length === 0 || invalidCount > 0) return;

    const payload = JSON.stringify({ items: validItems });
    if (new Blob([payload]).size > MAX_BULK_BYTES) {
      setParseError("Batch exceeds 512 KB size limit. Split into smaller batches.");
      return;
    }

    setSubmitting(true);
    setParseError(null);
    try {
      const res = await fetch("/api/transactions/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: payload,
      });
      const data = (await res.json()) as BulkInsertResult & { error?: string };
      if (!res.ok) {
        setParseError(data.error ?? "Bulk import failed");
        return;
      }
      setRawJson("");
      setRows([]);
      onCommitted(data);
      onClose();
    } catch {
      setParseError("Network error while committing batch.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={handleClose}
      title="Bulk JSON Paste"
      subtitle="Digitize notebook pages via Gemini & review before saving"
      maxWidthClass="md:max-w-3xl"
    >
      <div className="space-y-4">
        {/* Top Controls: Copy Gemini Prompt + Default Page Override */}
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-end sm:justify-between">
          <Button
            type="button"
            variant="secondary"
            onClick={() => void handleCopyPrompt()}
            className="w-full sm:w-auto"
          >
            {copied ? (
              <>
                <Check className="h-4 w-4 text-emerald-600" />
                Copied Gemini Prompt
              </>
            ) : (
              <>
                <Copy className="h-4 w-4" />
                <Sparkles className="h-3.5 w-3.5" />
                Copy Gemini Prompt
              </>
            )}
          </Button>

          <div className="flex items-center gap-2">
            <label
              htmlFor="default-page-override"
              className="whitespace-nowrap text-xs font-medium text-[var(--text-secondary)]"
            >
              Default Page #
            </label>
            <Input
              id="default-page-override"
              type="number"
              inputMode="numeric"
              min={1}
              value={defaultPage}
              onChange={(e) => {
                setDefaultPage(e.target.value);
                if (rawJson.trim()) {
                  parsePastedJson(rawJson, e.target.value);
                }
              }}
              className="w-24"
            />
          </div>
        </div>

        {/* JSON Textarea */}
        <div className="space-y-1.5">
          <textarea
            value={rawJson}
            onChange={(e) => parsePastedJson(e.target.value, defaultPage)}
            rows={4}
            placeholder='Paste JSON array here, e.g. [{"name":"Rajan Nair","address":"Sreeragam","amount":1001,"remarks":"","returned":false}]'
            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/40 p-3 font-mono text-xs text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]/40"
          />
        </div>

        {parseError && (
          <div className="flex items-center gap-2 rounded-xl bg-red-500/10 px-3 py-2 text-xs font-medium text-red-600 dark:text-red-400">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{parseError}</span>
          </div>
        )}

        {/* Live Editable Staging Table */}
        {rows.length > 0 && (
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-medium text-[var(--text-secondary)]">
                Staged: <strong className="text-[var(--text-primary)]">{rows.length}</strong>{" "}
                rows · Batch Total:{" "}
                <strong className="text-[var(--text-primary)]">
                  {formatCurrency(batchTotal, settings.currencyFormat)}
                </strong>
              </span>
              {invalidCount > 0 ? (
                <span className="font-semibold text-red-600 dark:text-red-400">
                  {invalidCount} invalid {invalidCount === 1 ? "row" : "rows"} (tap red cells to fix)
                </span>
              ) : (
                <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                  All rows valid & ready
                </span>
              )}
            </div>

            <div className="max-h-64 overflow-auto rounded-xl border border-[var(--border-subtle)]">
              <table className="w-full min-w-[560px] border-collapse text-left text-xs">
                <thead className="sticky top-0 bg-[var(--bg-muted)] text-[11px] uppercase text-[var(--text-secondary)]">
                  <tr>
                    <th className="px-2 py-2">Name *</th>
                    <th className="px-2 py-2">Address</th>
                    <th className="w-24 px-2 py-2">Amount *</th>
                    <th className="w-16 px-2 py-2">Pg *</th>
                    <th className="px-2 py-2">Remarks</th>
                    <th className="w-14 px-2 py-2 text-center">Ret</th>
                    <th className="w-10 px-2 py-2" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {rows.map((row) => (
                    <tr key={row.rowId} className="bg-[var(--bg-card)]">
                      <td className="p-1">
                        <input
                          value={row.name}
                          onChange={(e) =>
                            updateRowField(row.rowId, "name", e.target.value)
                          }
                          title={row.errors.name}
                          className={`min-h-9 w-full rounded-lg border px-2 text-xs ${
                            row.errors.name
                              ? "border-red-500 bg-red-500/10 text-red-700 dark:text-red-300"
                              : "border-transparent bg-transparent text-[var(--text-primary)] focus:border-[var(--border-subtle)]"
                          }`}
                        />
                      </td>
                      <td className="p-1">
                        <input
                          value={row.address}
                          onChange={(e) =>
                            updateRowField(row.rowId, "address", e.target.value)
                          }
                          title={row.errors.address}
                          className={`min-h-9 w-full rounded-lg border px-2 text-xs ${
                            row.errors.address
                              ? "border-red-500 bg-red-500/10"
                              : "border-transparent bg-transparent text-[var(--text-primary)] focus:border-[var(--border-subtle)]"
                          }`}
                        />
                      </td>
                      <td className="p-1">
                        <input
                          type="number"
                          value={row.amount}
                          onChange={(e) =>
                            updateRowField(row.rowId, "amount", e.target.value)
                          }
                          title={row.errors.amount}
                          className={`min-h-9 w-full rounded-lg border px-2 text-xs tabular-nums ${
                            row.errors.amount
                              ? "border-red-500 bg-red-500/10 text-red-700 dark:text-red-300"
                              : "border-transparent bg-transparent text-[var(--text-primary)] focus:border-[var(--border-subtle)]"
                          }`}
                        />
                      </td>
                      <td className="p-1">
                        <input
                          type="number"
                          value={row.pageNumber}
                          onChange={(e) =>
                            updateRowField(row.rowId, "pageNumber", e.target.value)
                          }
                          title={row.errors.pageNumber}
                          className={`min-h-9 w-full rounded-lg border px-2 text-xs tabular-nums ${
                            row.errors.pageNumber
                              ? "border-red-500 bg-red-500/10 text-red-700 dark:text-red-300"
                              : "border-transparent bg-transparent text-[var(--text-primary)] focus:border-[var(--border-subtle)]"
                          }`}
                        />
                      </td>
                      <td className="p-1">
                        <input
                          value={row.remarks}
                          onChange={(e) =>
                            updateRowField(row.rowId, "remarks", e.target.value)
                          }
                          className="min-h-9 w-full rounded-lg border border-transparent bg-transparent px-2 text-xs text-[var(--text-primary)] focus:border-[var(--border-subtle)]"
                        />
                      </td>
                      <td className="p-1 text-center">
                        <input
                          type="checkbox"
                          checked={row.returned}
                          onChange={(e) =>
                            updateRowField(row.rowId, "returned", e.target.checked)
                          }
                          className="h-4 w-4 accent-[var(--accent-primary)]"
                        />
                      </td>
                      <td className="p-1 text-center">
                        <button
                          type="button"
                          onClick={() => removeRow(row.rowId)}
                          aria-label="Remove row"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-red-500/10 hover:text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-1">
          <Button type="button" variant="ghost" onClick={handleClose}>
            Cancel
          </Button>
          <Button
            type="button"
            disabled={rows.length === 0 || invalidCount > 0 || submitting}
            onClick={() => void handleCommit()}
          >
            <Upload className="h-4 w-4" />
            {submitting
              ? "Importing..."
              : `Commit ${validItems.length} ${validItems.length === 1 ? "Entry" : "Entries"}`}
          </Button>
        </div>
      </div>
    </Sheet>
  );
}
