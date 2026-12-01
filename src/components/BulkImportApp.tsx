"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  BookmarkCheck,
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  FileJson,
  MapPin,
  Pencil,
  Save,
  Sparkles,
  Trash2,
  Undo2,
  Upload,
  User,
} from "lucide-react";
import { PinLockScreen } from "@/components/PinLockScreen";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet } from "@/components/ui/sheet";
import { formatCurrency, hexToRgba } from "@/lib/format";
import {
  BulkStagingItemSchema,
  DEFAULT_SETTINGS,
  MAX_BULK_BYTES,
  MAX_BULK_RECORDS,
  SettingsSchema,
  TransactionInputSchema,
  type LedgerSettings,
  type TransactionInput,
} from "@/lib/validation";
import type { BulkInsertResult } from "@/types/ledger";

const SETTINGS_STORAGE_KEY = "kalyana-kuri-settings-v1";
const BULK_DRAFT_STORAGE_KEY = "giftbox-bulk-draft-v1";

const GEMINI_PROMPT = `Translate the attached handwritten Malayalam Kalyana Kuri notebook page into a valid JSON array ONLY (no markdown, no explanation).
Use this exact schema for every row:
[{"name":"","address":"","amount":0,"bookNumber":1,"pageNumber":1,"remarks":"","returned":false,"returnedAmount":0}]
Rules:
- Transliterate Malayalam names and house names (veettuperu) cleanly into English.
- "address": house name and place if written, otherwise "".
- "amount": numeric value in INR (0 if only gift/gold and note it in remarks).
- "bookNumber": 1 or 2 (notebook volume number).
- "pageNumber": integer page number shown on the notebook page.
- "remarks": any extra note (gold weight, relation, return status), otherwise "".
- "returned": true if explicitly marked returned/settled, otherwise false.
- "returnedAmount": numeric returned amount if returned, otherwise 0.`;

export interface StagedRow {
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
      | "name"
      | "address"
      | "amount"
      | "bookNumber"
      | "pageNumber"
      | "remarks"
      | "returnedAmount",
      string
    >
  >;
  validData: TransactionInput | null;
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

interface RowEditorSheetProps {
  row: StagedRow | null;
  onClose: () => void;
  onSave: (updated: StagedRow) => void;
  onDelete: (rowId: string) => void;
}

function RowEditorSheet({
  row,
  onClose,
  onSave,
  onDelete,
}: RowEditorSheetProps) {
  const [name, setName] = React.useState(row?.name ?? "");
  const [address, setAddress] = React.useState(row?.address ?? "");
  const [amount, setAmount] = React.useState(row?.amount ?? "");
  const [bookNumber, setBookNumber] = React.useState(row?.bookNumber ?? "1");
  const [pageNumber, setPageNumber] = React.useState(row?.pageNumber ?? "1");
  const [remarks, setRemarks] = React.useState(row?.remarks ?? "");
  const [returned, setReturned] = React.useState(row?.returned ?? false);
  const [returnedAmount, setReturnedAmount] = React.useState(
    row?.returnedAmount ?? "0"
  );

  if (!row) return null;

  const previewValidated = validateStagedRow({
    rowId: row.rowId,
    name,
    address,
    amount,
    bookNumber,
    pageNumber,
    remarks,
    returned,
    returnedAmount,
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(previewValidated);
    onClose();
  };

  return (
    <Sheet
      open={Boolean(row)}
      onClose={onClose}
      title="Edit Entry"
      subtitle="Fix details visually without editing JSON"
    >
      <form onSubmit={handleSubmit} className="space-y-3.5">
        <div className="space-y-1">
          <label className="text-xs font-medium text-[var(--text-secondary)]">
            Name *
          </label>
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Full name"
            maxLength={120}
          />
          {previewValidated.errors.name && (
            <p className="text-[11px] font-medium text-red-600 dark:text-red-400">
              {previewValidated.errors.name}
            </p>
          )}
        </div>

        <div className="space-y-1">
          <label className="text-xs font-medium text-[var(--text-secondary)]">
            House Name / Place (Veettuperu)
          </label>
          <Input
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="House name, place"
            maxLength={200}
          />
          {previewValidated.errors.address && (
            <p className="text-[11px] font-medium text-red-600 dark:text-red-400">
              {previewValidated.errors.address}
            </p>
          )}
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          <div className="space-y-1">
            <label className="text-xs font-medium text-[var(--text-secondary)]">
              Amount (₹) *
            </label>
            <Input
              type="number"
              inputMode="numeric"
              min={0}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
            {previewValidated.errors.amount && (
              <p className="text-[11px] font-medium text-red-600 dark:text-red-400">
                {previewValidated.errors.amount}
              </p>
            )}
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-[var(--text-secondary)]">
              Book *
            </label>
            <div className="flex min-h-11 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-1">
              {(["1", "2"] as const).map((b) => (
                <button
                  key={b}
                  type="button"
                  onClick={() => setBookNumber(b)}
                  className={`flex-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                    bookNumber === b
                      ? "bg-[var(--accent-primary)] text-[var(--accent-primary-fg)]"
                      : "text-[var(--text-secondary)]"
                  }`}
                >
                  B{b}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-[var(--text-secondary)]">
              Page # *
            </label>
            <Input
              type="number"
              inputMode="numeric"
              min={1}
              value={pageNumber}
              onChange={(e) => setPageNumber(e.target.value)}
            />
            {previewValidated.errors.pageNumber && (
              <p className="text-[11px] font-medium text-red-600 dark:text-red-400">
                {previewValidated.errors.pageNumber}
              </p>
            )}
          </div>
        </div>

        <div className="space-y-1">
          <label className="text-xs font-medium text-[var(--text-secondary)]">
            Remarks
          </label>
          <Input
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
            placeholder="Optional remarks"
            maxLength={300}
          />
        </div>

        <label className="flex min-h-11 cursor-pointer items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 px-3.5 py-2">
          <span className="text-sm font-medium text-[var(--text-primary)]">
            Already Returned?
          </span>
          <input
            type="checkbox"
            checked={returned}
            onChange={(e) => {
              const checked = e.target.checked;
              setReturned(checked);
              if (checked && (returnedAmount === "" || returnedAmount === "0")) {
                setReturnedAmount(amount || "0");
              }
            }}
            className="h-5 w-5 accent-[var(--accent-primary)]"
          />
        </label>

        {returned && (
          <div className="space-y-1">
            <label className="text-xs font-medium text-[var(--text-secondary)]">
              Returned Amount (₹)
            </label>
            <Input
              type="number"
              inputMode="numeric"
              min={0}
              value={returnedAmount}
              onChange={(e) => setReturnedAmount(e.target.value)}
            />
          </div>
        )}

        <div className="flex items-center justify-between gap-2 pt-2">
          <Button
            type="button"
            variant="danger"
            size="sm"
            onClick={() => {
              onDelete(row.rowId);
              onClose();
            }}
          >
            <Trash2 className="h-4 w-4" />
            Remove
          </Button>
          <div className="flex gap-2">
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit">Apply Fix</Button>
          </div>
        </div>
      </form>
    </Sheet>
  );
}

interface BulkImportAppProps {
  initialAuthenticated: boolean;
}

export function BulkImportApp({ initialAuthenticated }: BulkImportAppProps) {
  const [authenticated, setAuthenticated] = React.useState(initialAuthenticated);
  const [settings, setSettings] = React.useState<LedgerSettings>(DEFAULT_SETTINGS);

  const [rawJson, setRawJson] = React.useState("");
  const [defaultBook, setDefaultBook] = React.useState<"1" | "2">("1");
  const [defaultPage, setDefaultPage] = React.useState("1");
  const [rows, setRows] = React.useState<StagedRow[]>([]);
  const [parseError, setParseError] = React.useState<string | null>(null);
  const [copied, setCopied] = React.useState(false);

  const [filterMode, setFilterMode] = React.useState<"all" | "errors">("all");
  const [editingRow, setEditingRow] = React.useState<StagedRow | null>(null);
  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [draftSavedAt, setDraftSavedAt] = React.useState<string | null>(null);

  const [undoBanner, setUndoBanner] = React.useState<{
    batchId: string;
    insertedCount: number;
    totalAmount: number;
    secondsLeft: number;
  } | null>(null);

  // Load settings & saved draft asynchronously on mount
  React.useEffect(() => {
    const timer = setTimeout(() => {
      try {
        const rawSettings = localStorage.getItem(SETTINGS_STORAGE_KEY);
        if (rawSettings) {
          const parsed = SettingsSchema.safeParse(JSON.parse(rawSettings));
          if (parsed.success) setSettings(parsed.data);
        }
      } catch {
        // Ignore
      }

      try {
        const rawDraft = localStorage.getItem(BULK_DRAFT_STORAGE_KEY);
        if (rawDraft) {
          const draft = JSON.parse(rawDraft) as {
            rawJson?: string;
            defaultBook?: "1" | "2";
            defaultPage?: string;
            rows?: Array<Omit<StagedRow, "errors" | "validData">>;
            savedAt?: string;
          };
          if (draft.defaultBook === "1" || draft.defaultBook === "2") {
            setDefaultBook(draft.defaultBook);
          }
          if (typeof draft.defaultPage === "string") {
            setDefaultPage(draft.defaultPage);
          }
          if (typeof draft.rawJson === "string") {
            setRawJson(draft.rawJson);
          }
          if (Array.isArray(draft.rows) && draft.rows.length > 0) {
            setRows(draft.rows.map(validateStagedRow));
            setDraftSavedAt(draft.savedAt ?? "Saved draft");
          }
        }
      } catch {
        // Ignore corrupt draft
      }
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  React.useEffect(() => {
    document.documentElement.setAttribute("data-theme", settings.theme);
  }, [settings.theme]);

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

  const persistDraft = React.useCallback(
    (
      nextRows: StagedRow[],
      nextRawJson: string,
      nextBook: "1" | "2",
      nextPage: string
    ) => {
      try {
        if (nextRows.length === 0 && !nextRawJson.trim()) {
          localStorage.removeItem(BULK_DRAFT_STORAGE_KEY);
          setDraftSavedAt(null);
          return;
        }
        const savedAt = new Date().toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        });
        const serializableRows = nextRows.map((r) => ({
          rowId: r.rowId,
          name: r.name,
          address: r.address,
          amount: r.amount,
          bookNumber: r.bookNumber,
          pageNumber: r.pageNumber,
          remarks: r.remarks,
          returned: r.returned,
          returnedAmount: r.returnedAmount,
        }));
        localStorage.setItem(
          BULK_DRAFT_STORAGE_KEY,
          JSON.stringify({
            rawJson: nextRawJson,
            defaultBook: nextBook,
            defaultPage: nextPage,
            rows: serializableRows,
            savedAt,
          })
        );
        setDraftSavedAt(`Draft saved ${savedAt}`);
      } catch {
        // Ignore storage quota errors
      }
    },
    []
  );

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
        setParseError(
          "Pasted JSON exceeds 512 KB limit. Split into smaller batches."
        );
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

  const handleSaveRowFix = (updated: StagedRow) => {
    const nextRows = rows.map((r) => (r.rowId === updated.rowId ? updated : r));
    setRows(nextRows);
    persistDraft(nextRows, rawJson, defaultBook, defaultPage);
  };

  const handleDeleteRow = (rowId: string) => {
    const nextRows = rows.filter((r) => r.rowId !== rowId);
    setRows(nextRows);
    persistDraft(nextRows, rawJson, defaultBook, defaultPage);
  };

  const handleClearDraft = () => {
    setRawJson("");
    setRows([]);
    setParseError(null);
    persistDraft([], "", defaultBook, defaultPage);
  };

  const invalidRows = rows.filter((r) => !r.validData);
  const validItems = rows
    .map((r) => r.validData)
    .filter((v): v is TransactionInput => v !== null);
  const batchTotal = validItems.reduce((sum, item) => sum + item.amount, 0);
  const book1Count = validItems.filter((i) => i.bookNumber === 1).length;
  const book2Count = validItems.filter((i) => i.bookNumber === 2).length;
  const returnedCount = validItems.filter((i) => i.returned).length;

  const visibleRows = filterMode === "errors" ? invalidRows : rows;

  const handleCommit = async () => {
    if (rows.length === 0 || invalidRows.length > 0) return;

    const verifiedItems: TransactionInput[] = [];
    for (let i = 0; i < validItems.length; i++) {
      const check = TransactionInputSchema.safeParse(validItems[i]);
      if (!check.success) {
        setParseError(
          `Row ${i + 1} failed client verification: ${check.error.issues[0]?.message ?? "Invalid data"}`
        );
        setConfirmOpen(false);
        return;
      }
      verifiedItems.push(check.data);
    }

    const payload = JSON.stringify({ items: verifiedItems });
    if (new Blob([payload]).size > MAX_BULK_BYTES) {
      setParseError(
        "Batch exceeds 512 KB size limit. Split into smaller batches."
      );
      setConfirmOpen(false);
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
        setConfirmOpen(false);
        return;
      }

      setConfirmOpen(false);
      setRawJson("");
      setRows([]);
      persistDraft([], "", defaultBook, defaultPage);
      setUndoBanner({
        batchId: data.batchId,
        insertedCount: data.insertedCount,
        totalAmount: data.totalAmount,
        secondsLeft: 30,
      });
    } catch {
      setParseError("Network error while committing batch.");
      setConfirmOpen(false);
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
    }
  };

  if (!authenticated) {
    return <PinLockScreen onUnlocked={() => setAuthenticated(true)} />;
  }

  return (
    <div className="min-h-dvh bg-[var(--bg-page)] pb-24 md:pb-10">
      <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-page)]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <Link
              href="/profile"
              aria-label="Back to Profile"
              className="flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)] hover:bg-[var(--bg-muted)]"
            >
              <ArrowLeft className="h-5 w-5" />
            </Link>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-[var(--text-primary)]">
                Bulk Import
              </h1>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Paste JSON, save draft, preview & fix visually
              </p>
            </div>
          </div>

          <div className="hidden items-center gap-2 md:flex">
            <Link
              href="/"
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-muted)]"
            >
              <BookOpen className="h-4 w-4" />
              Ledger
            </Link>
            <Link
              href="/profile"
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-muted)]"
            >
              <User className="h-4 w-4" />
              Profile
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-4 px-4 pt-4">
        {undoBanner && (
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--accent-primary)]/12 px-4 py-3 text-xs">
            <div>
              <p className="font-semibold text-[var(--text-primary)]">
                Saved {undoBanner.insertedCount} entries (
                {formatCurrency(undoBanner.totalAmount, settings.currencyFormat)}
                )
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

        {/* Step 1: Paste JSON + Save Draft Next to It */}
        <section className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 sm:p-5">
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
                  htmlFor="bulk-default-page"
                  className="whitespace-nowrap text-xs font-medium text-[var(--text-secondary)]"
                >
                  Default Pg #
                </label>
                <Input
                  id="bulk-default-page"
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

          {/* JSON Paste + Save Draft Side-by-Side */}
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-stretch">
            <textarea
              value={rawJson}
              onChange={(e) =>
                parsePastedJson(e.target.value, defaultBook, defaultPage)
              }
              rows={4}
              placeholder='Paste JSON array here, e.g. [{"name":"Rajan Nair","address":"Sreeragam","amount":1001,"bookNumber":1,"pageNumber":4,"remarks":"","returned":false}]'
              className="flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/40 p-3 font-mono text-xs text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]/40"
            />

            <div className="flex flex-row gap-2 sm:w-44 sm:flex-col">
              <Button
                type="button"
                variant="outline"
                disabled={rows.length === 0 && !rawJson.trim()}
                onClick={() =>
                  persistDraft(rows, rawJson, defaultBook, defaultPage)
                }
                className="flex-1 sm:flex-initial"
              >
                <Save className="h-4 w-4" />
                Save Draft
              </Button>
              {(rows.length > 0 || rawJson.trim()) && (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={handleClearDraft}
                  className="flex-1 text-red-600 hover:bg-red-500/10 hover:text-red-600 sm:flex-initial"
                >
                  <Trash2 className="h-4 w-4" />
                  Clear
                </Button>
              )}
              {draftSavedAt && (
                <div className="hidden items-center gap-1.5 rounded-xl bg-[var(--bg-muted)] px-3 py-2 text-[11px] font-medium text-[var(--text-secondary)] sm:flex">
                  <BookmarkCheck className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  <span className="truncate">{draftSavedAt}</span>
                </div>
              )}
            </div>
          </div>

          {draftSavedAt && (
            <p className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-secondary)] sm:hidden">
              <BookmarkCheck className="h-3.5 w-3.5 text-emerald-600" />
              {draftSavedAt}
            </p>
          )}

          {parseError && (
            <div className="flex items-center gap-2 rounded-xl bg-red-500/10 px-3 py-2 text-xs font-medium text-red-600 dark:text-red-400">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{parseError}</span>
            </div>
          )}
        </section>

        {/* Step 2: Visual Preview & Mistake Editor (No Raw JSON Editing) */}
        {rows.length > 0 && (
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-4 py-3">
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <span className="font-semibold text-[var(--text-primary)]">
                  Preview ({rows.length}{" "}
                  {rows.length === 1 ? "entry" : "entries"})
                </span>
                <span className="text-[var(--text-secondary)]">
                  Total:{" "}
                  <strong className="tabular-nums text-[var(--text-primary)]">
                    {formatCurrency(batchTotal, settings.currencyFormat)}
                  </strong>
                </span>
                {invalidRows.length > 0 ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-red-500/12 px-2.5 py-0.5 font-semibold text-red-600 dark:text-red-400">
                    <AlertCircle className="h-3 w-3" />
                    {invalidRows.length}{" "}
                    {invalidRows.length === 1 ? "mistake" : "mistakes"} — tap
                    card to fix
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 px-2.5 py-0.5 font-semibold text-emerald-600 dark:text-emerald-400">
                    <CheckCircle2 className="h-3 w-3" />
                    All verified
                  </span>
                )}
              </div>

              {invalidRows.length > 0 && (
                <div className="flex rounded-xl border border-[var(--border-subtle)] p-0.5">
                  <button
                    type="button"
                    onClick={() => setFilterMode("all")}
                    className={`min-h-8 rounded-lg px-2.5 text-xs font-medium cursor-pointer ${
                      filterMode === "all"
                        ? "bg-[var(--accent-primary)] text-[var(--accent-primary-fg)]"
                        : "text-[var(--text-secondary)]"
                    }`}
                  >
                    All ({rows.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilterMode("errors")}
                    className={`min-h-8 rounded-lg px-2.5 text-xs font-medium cursor-pointer ${
                      filterMode === "errors"
                        ? "bg-red-600 text-white"
                        : "text-red-600"
                    }`}
                  >
                    Mistakes ({invalidRows.length})
                  </button>
                </div>
              )}
            </div>

            {/* Visual Preview Cards */}
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {visibleRows.map((row) => {
                const hasError = !row.validData;
                const firstError = Object.values(row.errors)[0];
                const badgeColor = hasError
                  ? "#ef4444"
                  : row.returned
                    ? settings.returnedYesColor
                    : settings.returnedNoColor;

                return (
                  <div
                    key={row.rowId}
                    role="button"
                    tabIndex={0}
                    onClick={() => setEditingRow(row)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setEditingRow(row);
                      }
                    }}
                    className={`cursor-pointer rounded-2xl border p-3.5 transition hover:shadow-sm active:scale-[0.99] ${
                      hasError
                        ? "border-red-500/60 bg-red-500/5"
                        : "border-[var(--border-subtle)] bg-[var(--bg-card)]"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <h3 className="truncate text-sm font-semibold text-[var(--text-primary)]">
                            {row.name || "(Missing name)"}
                          </h3>
                          <span className="shrink-0 rounded-md bg-[var(--bg-muted)] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[var(--text-secondary)]">
                            B{row.bookNumber || "?"}·p.{row.pageNumber || "?"}
                          </span>
                        </div>

                        {row.address && (
                          <p className="mt-1 flex items-center gap-1 truncate text-xs text-[var(--text-secondary)]">
                            <MapPin className="h-3 w-3 shrink-0 opacity-70" />
                            <span className="truncate">{row.address}</span>
                          </p>
                        )}
                      </div>

                      <span className="shrink-0 text-base font-bold tabular-nums text-[var(--text-primary)]">
                        {row.amount !== ""
                          ? formatCurrency(
                              Number(row.amount) || 0,
                              settings.currencyFormat
                            )
                          : "—"}
                      </span>
                    </div>

                    <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-[var(--border-subtle)]/60 pt-2">
                      {hasError ? (
                        <span className="flex items-center gap-1 text-[11px] font-semibold text-red-600 dark:text-red-400">
                          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                          {firstError ?? "Tap to fix"}
                        </span>
                      ) : (
                        <span
                          className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold"
                          style={{
                            backgroundColor: hexToRgba(badgeColor, 0.14),
                            color: badgeColor,
                          }}
                        >
                          {row.returned ? "Yes · Returned" : "No · Pending"}
                        </span>
                      )}

                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--text-secondary)]">
                        <Pencil className="h-3 w-3" />
                        Edit
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex justify-end pt-1">
              <Button
                type="button"
                size="lg"
                disabled={rows.length === 0 || invalidRows.length > 0}
                onClick={() => setConfirmOpen(true)}
                className="w-full sm:w-auto"
              >
                <Upload className="h-4 w-4" />
                Review & Save ({validItems.length}{" "}
                {validItems.length === 1 ? "Entry" : "Entries"})
              </Button>
            </div>
          </section>
        )}
      </main>

      {/* Mobile Bottom Nav */}
      <nav
        aria-label="Primary navigation"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border-subtle)] bg-[var(--bg-card)]/95 px-4 py-2.5 backdrop-blur-md md:hidden"
      >
        <div className="mx-auto flex max-w-md items-center gap-2">
          <Link
            href="/"
            className="flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] text-xs font-semibold text-[var(--text-primary)]"
          >
            <BookOpen className="h-4 w-4" />
            Ledger
          </Link>
          <span className="flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[var(--accent-primary)] text-xs font-semibold text-[var(--accent-primary-fg)]">
            <FileJson className="h-4 w-4" />
            Bulk
          </span>
          <Link
            href="/profile"
            className="flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] text-xs font-semibold text-[var(--text-primary)]"
          >
            <User className="h-4 w-4" />
            Profile
          </Link>
        </div>
      </nav>

      {/* Visual Row Mistake Editor Sheet */}
      <RowEditorSheet
        key={editingRow?.rowId ?? "none"}
        row={editingRow}
        onClose={() => setEditingRow(null)}
        onSave={handleSaveRowFix}
        onDelete={handleDeleteRow}
      />

      {/* Step 3: Final Save Preview Confirmation Sheet */}
      <Sheet
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Confirm Bulk Save"
        subtitle="Final preview before writing to your ledger"
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/40 p-3">
              <p className="text-[11px] font-medium text-[var(--text-secondary)]">
                Total Entries
              </p>
              <p className="mt-1 text-xl font-bold tabular-nums text-[var(--text-primary)]">
                {validItems.length}
              </p>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/40 p-3">
              <p className="text-[11px] font-medium text-[var(--text-secondary)]">
                Total Amount
              </p>
              <p className="mt-1 text-xl font-bold tabular-nums text-[var(--text-primary)]">
                {formatCurrency(batchTotal, settings.currencyFormat)}
              </p>
            </div>
          </div>

          <div className="space-y-1.5 rounded-xl border border-[var(--border-subtle)] p-3 text-xs text-[var(--text-secondary)]">
            <div className="flex justify-between">
              <span>Book 1 entries</span>
              <strong className="tabular-nums text-[var(--text-primary)]">
                {book1Count}
              </strong>
            </div>
            <div className="flex justify-between">
              <span>Book 2 entries</span>
              <strong className="tabular-nums text-[var(--text-primary)]">
                {book2Count}
              </strong>
            </div>
            <div className="flex justify-between">
              <span>Already returned</span>
              <strong className="tabular-nums text-[var(--text-primary)]">
                {returnedCount}
              </strong>
            </div>
            <div className="flex justify-between">
              <span>Pending return</span>
              <strong className="tabular-nums text-[var(--text-primary)]">
                {validItems.length - returnedCount}
              </strong>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setConfirmOpen(false)}
            >
              Back
            </Button>
            <Button
              type="button"
              disabled={submitting}
              onClick={() => void handleCommit()}
            >
              <Upload className="h-4 w-4" />
              {submitting ? "Saving..." : "Confirm & Save"}
            </Button>
          </div>
        </div>
      </Sheet>
    </div>
  );
}
