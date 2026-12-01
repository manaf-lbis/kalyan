"use client";

import * as React from "react";
import {
  AlertCircle,
  Check,
  Copy,
  Sparkles,
  Trash2,
  Undo2,
  Upload,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
[{"name":"","address":"","amount":0,"bookNumber":1,"pageNumber":1,"remarks":"","returned":false}]
Rules:
- Transliterate Malayalam names and house names (veettuperu) cleanly into English.
- "address": house name and place if written, otherwise "".
- "amount": numeric value in INR (0 if only gift/gold and note it in remarks).
- "bookNumber": 1 or 2 (notebook volume number).
- "pageNumber": integer page number shown on the notebook page.
- "remarks": any extra note (gold weight, relation, return status), otherwise "".
- "returned": true if explicitly marked returned/settled, otherwise false.`;

interface StagedRow {
  rowId: string;
  name: string;
  address: string;
  amount: string;
  bookNumber: string;
  pageNumber: string;
  remarks: string;
  returned: boolean;
  returnedAmount: string;
  errors: Partial<
    Record<
      "name" | "address" | "amount" | "bookNumber" | "pageNumber" | "remarks",
      string
    >
  >;
  validData: TransactionInput | null;
}

interface BulkPastePanelProps {
  settings: LedgerSettings;
  onChanged?: () => void;
}

function validateStagedRow(
  row: Omit<StagedRow, "errors" | "validData">
): StagedRow {
  const parsed = TransactionInputSchema.safeParse({
    name: row.name,
    address: row.address,
    amount: row.amount === "" ? -1 : Number(row.amount),
    bookNumber: row.bookNumber === "" ? 0 : Number(row.bookNumber),
    pageNumber: row.pageNumber === "" ? 0 : Number(row.pageNumber),
    remarks: row.remarks,
    returned: row.returned,
    returnedAmount:
      row.returnedAmount === "" ? 0 : Number(row.returnedAmount),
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

export function BulkPastePanel({ settings, onChanged }: BulkPastePanelProps) {
  const [rawJson, setRawJson] = React.useState("");
  const [defaultBook, setDefaultBook] = React.useState<"1" | "2">("1");
  const [defaultPage, setDefaultPage] = React.useState("1");
  const [rows, setRows] = React.useState<StagedRow[]>([]);
  const [parseError, setParseError] = React.useState<string | null>(null);
  const [copied, setCopied] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);

  const [undoBanner, setUndoBanner] = React.useState<{
    batchId: string;
    insertedCount: number;
    totalAmount: number;
    secondsLeft: number;
  } | null>(null);

  React.useEffect(() => {
    if (!undoBanner) return;
    const timer = setTimeout(() => {
      setUndoBanner((prev) =>
        prev && prev.secondsLeft > 1
          ? { ...prev, secondsLeft: prev.secondsLeft - 1 }
          : null
      );
    }, 1000);
    return () => clearTimeout(timer);
  }, [undoBanner]);

  const parsePastedJson = React.useCallback(
    (text: string, bookOverride: "1" | "2", pageOverrideStr: string) => {
      setRawJson(text);
      setParseError(null);

      const trimmed = text.trim();
      if (!trimmed) {
        setRows([]);
        return;
      }

      const cleaned = trimmed
        .replace(/^```(?:json)?\s*/i, "")
        .replace(/\s*```$/i, "")
        .trim();

      if (new Blob([cleaned]).size > MAX_BULK_BYTES) {
        setParseError("Pasted JSON exceeds 512 KB limit. Split into smaller batches.");
        setRows([]);
        return;
      }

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

      if (parsed.length === 0) {
        setParseError("JSON array is empty.");
        setRows([]);
        return;
      }

      if (parsed.length > MAX_BULK_RECORDS) {
        setParseError(
          `Too many records (${parsed.length}). Maximum is ${MAX_BULK_RECORDS} per batch.`
        );
        setRows([]);
        return;
      }

      const fallbackPage = Math.max(1, parseInt(pageOverrideStr, 10) || 1);

      const staged: StagedRow[] = parsed.map((item, idx) => {
        const rough = BulkStagingItemSchema.safeParse(item);
        const obj = (
          typeof item === "object" && item !== null ? item : {}
        ) as Record<string, unknown>;

        const resolvedBook =
          rough.success && rough.data.bookNumber !== undefined
            ? String(rough.data.bookNumber)
            : obj.bookNumber !== undefined &&
                obj.bookNumber !== null &&
                obj.bookNumber !== ""
              ? String(obj.bookNumber)
              : bookOverride;

        const resolvedPage =
          rough.success && rough.data.pageNumber !== undefined
            ? String(rough.data.pageNumber)
            : obj.pageNumber !== undefined &&
                obj.pageNumber !== null &&
                obj.pageNumber !== ""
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
          bookNumber: resolvedBook,
          pageNumber: resolvedPage,
          remarks:
            typeof obj.remarks === "string"
              ? obj.remarks
              : String(obj.remarks ?? ""),
          returned: Boolean(obj.returned),
          returnedAmount:
            obj.returnedAmount !== undefined && obj.returnedAmount !== null
              ? String(obj.returnedAmount)
              : "0",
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
    field:
      | "name"
      | "address"
      | "amount"
      | "bookNumber"
      | "pageNumber"
      | "remarks"
      | "returned",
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

    // Client-side final strict Zod verification before sending
    const verifiedItems: TransactionInput[] = [];
    for (let i = 0; i < validItems.length; i++) {
      const check = TransactionInputSchema.safeParse(validItems[i]);
      if (!check.success) {
        setParseError(
          `Row ${i + 1} failed client verification: ${check.error.issues[0]?.message ?? "Invalid data"}`
        );
        return;
      }
      verifiedItems.push(check.data);
    }

    const payload = JSON.stringify({ items: verifiedItems });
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
      const data = (await res.json()) as BulkInsertResult & {
        error?: string;
        details?: Array<{ path: string; message: string }>;
      };
      if (!res.ok) {
        const detailMsg = data.details?.[0]
          ? ` (${data.details[0].path}: ${data.details[0].message})`
          : "";
        setParseError((data.error ?? "Bulk import failed") + detailMsg);
        return;
      }
      setRawJson("");
      setRows([]);
      setUndoBanner({
        batchId: data.batchId,
        insertedCount: data.insertedCount,
        totalAmount: data.totalAmount,
        secondsLeft: 30,
      });
      onChanged?.();
    } catch {
      setParseError("Network error while committing batch.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleUndoBatch = async () => {
    if (!undoBanner) return;
    const batchId = undoBanner.batchId;
    setUndoBanner(null);

    const res = await fetch("/api/transactions/bulk", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ batchId }),
    });
    if (!res.ok) {
      setParseError("Failed to undo batch.");
      return;
    }
    onChanged?.();
  };

  return (
    <section className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 sm:p-5">
      <div>
        <h2 className="text-base font-semibold text-[var(--text-primary)]">
          Bulk JSON Entry
        </h2>
        <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
          Digitize Book 1 or Book 2 pages via Gemini. Verified on both client &
          server before saving.
        </p>
      </div>

      {undoBanner && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--accent-primary)]/10 px-3.5 py-2.5 text-xs">
          <div>
            <p className="font-semibold text-[var(--text-primary)]">
              Imported {undoBanner.insertedCount} entries (
              {formatCurrency(undoBanner.totalAmount, settings.currencyFormat)})
            </p>
            <p className="text-[var(--text-secondary)]">
              Soft-delete undo available for {undoBanner.secondsLeft}s
            </p>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => void handleUndoBatch()}
          >
            <Undo2 className="h-3.5 w-3.5" />
            Undo
          </Button>
        </div>
      )}

      {/* Top Controls: Copy Gemini Prompt + Default Book + Default Page */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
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

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-medium text-[var(--text-secondary)]">
              Default Book
            </span>
            <div className="flex rounded-xl border border-[var(--border-subtle)] p-0.5">
              {(["1", "2"] as const).map((b) => (
                <button
                  key={b}
                  type="button"
                  onClick={() => {
                    setDefaultBook(b);
                    if (rawJson.trim()) {
                      parsePastedJson(rawJson, b, defaultPage);
                    }
                  }}
                  className={`min-h-9 rounded-lg px-2.5 text-xs font-medium transition cursor-pointer ${
                    defaultBook === b
                      ? "bg-[var(--accent-primary)] text-[var(--accent-primary-fg)]"
                      : "text-[var(--text-secondary)]"
                  }`}
                >
                  Book {b}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <label
              htmlFor="profile-default-page"
              className="whitespace-nowrap text-xs font-medium text-[var(--text-secondary)]"
            >
              Default Pg #
            </label>
            <Input
              id="profile-default-page"
              type="number"
              inputMode="numeric"
              min={1}
              value={defaultPage}
              onChange={(e) => {
                setDefaultPage(e.target.value);
                if (rawJson.trim()) {
                  parsePastedJson(rawJson, defaultBook, e.target.value);
                }
              }}
              className="w-20"
            />
          </div>
        </div>
      </div>

      {/* JSON Textarea */}
      <textarea
        value={rawJson}
        onChange={(e) =>
          parsePastedJson(e.target.value, defaultBook, defaultPage)
        }
        rows={4}
        placeholder='Paste JSON array here, e.g. [{"name":"Rajan Nair","address":"Sreeragam","amount":1001,"bookNumber":1,"pageNumber":4,"remarks":"","returned":false}]'
        className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/40 p-3 font-mono text-xs text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]/40"
      />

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
              Staged:{" "}
              <strong className="text-[var(--text-primary)]">
                {rows.length}
              </strong>{" "}
              rows · Batch Total:{" "}
              <strong className="text-[var(--text-primary)]">
                {formatCurrency(batchTotal, settings.currencyFormat)}
              </strong>
            </span>
            {invalidCount > 0 ? (
              <span className="font-semibold text-red-600 dark:text-red-400">
                {invalidCount} invalid {invalidCount === 1 ? "row" : "rows"}{" "}
                (tap red cells to fix)
              </span>
            ) : (
              <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                All rows verified & ready
              </span>
            )}
          </div>

          <div className="max-h-72 overflow-auto rounded-xl border border-[var(--border-subtle)]">
            <table className="w-full min-w-[620px] border-collapse text-left text-xs">
              <thead className="sticky top-0 bg-[var(--bg-muted)] text-[11px] uppercase text-[var(--text-secondary)]">
                <tr>
                  <th className="px-2 py-2">Name *</th>
                  <th className="px-2 py-2">Address</th>
                  <th className="w-24 px-2 py-2">Amount *</th>
                  <th className="w-16 px-2 py-2">Book *</th>
                  <th className="w-16 px-2 py-2">Pg *</th>
                  <th className="px-2 py-2">Remarks</th>
                  <th className="w-12 px-2 py-2 text-center">Ret</th>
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
                      <select
                        value={row.bookNumber}
                        onChange={(e) =>
                          updateRowField(row.rowId, "bookNumber", e.target.value)
                        }
                        title={row.errors.bookNumber}
                        className={`min-h-9 w-full rounded-lg border px-1.5 text-xs ${
                          row.errors.bookNumber
                            ? "border-red-500 bg-red-500/10 text-red-700 dark:text-red-300"
                            : "border-transparent bg-transparent text-[var(--text-primary)] focus:border-[var(--border-subtle)]"
                        }`}
                      >
                        <option value="1">B1</option>
                        <option value="2">B2</option>
                      </select>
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

      <div className="flex justify-end">
        <Button
          type="button"
          disabled={rows.length === 0 || invalidCount > 0 || submitting}
          onClick={() => void handleCommit()}
        >
          <Upload className="h-4 w-4" />
          {submitting
            ? "Verifying & Importing..."
            : `Commit ${validItems.length} ${validItems.length === 1 ? "Entry" : "Entries"}`}
        </Button>
      </div>
    </section>
  );
}
