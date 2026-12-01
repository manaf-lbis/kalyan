"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  Check,
  CheckCircle2,
  Cloud,
  Copy,
  FileJson,
  Sparkles,
  Trash2,
  Undo2,
  Upload,
  User,
} from "lucide-react";
import { PinLockScreen } from "@/components/PinLockScreen";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatCurrency } from "@/lib/format";
import {
  BulkDraftItemSchema,
  BulkDraftPatchSchema,
  BulkDraftReplaceSchema,
  BulkStagingItemSchema,
  DEFAULT_SETTINGS,
  MAX_BULK_BYTES,
  MAX_BULK_RECORDS,
  SettingsSchema,
  TransactionInputSchema,
  type BulkDraftItemDTO,
  type LedgerSettings,
  type TransactionInput,
} from "@/lib/validation";
import type { BulkInsertResult } from "@/types/ledger";

const SETTINGS_STORAGE_KEY = "kalyana-kuri-settings-v1";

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

export interface StagedRow extends BulkDraftItemDTO {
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

function validateStagedRow(row: BulkDraftItemDTO): StagedRow {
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

function serializeRowsToJson(rows: StagedRow[]): string {
  if (rows.length === 0) return "";
  const plain = rows.map((r) => ({
    name: r.name,
    address: r.address,
    amount: r.amount === "" ? 0 : Number(r.amount),
    bookNumber: r.bookNumber === "" ? 1 : Number(r.bookNumber),
    pageNumber: r.pageNumber === "" ? 1 : Number(r.pageNumber),
    remarks: r.remarks,
    returned: r.returned,
    returnedAmount: r.returned
      ? r.returnedAmount === ""
        ? 0
        : Number(r.returnedAmount)
      : 0,
  }));
  return JSON.stringify(plain, null, 2);
}

function toDraftItemDTO(row: StagedRow): BulkDraftItemDTO {
  return {
    rowId: row.rowId,
    name: row.name,
    address: row.address,
    amount: row.amount,
    bookNumber: row.bookNumber,
    pageNumber: row.pageNumber,
    remarks: row.remarks,
    returned: row.returned,
    returnedAmount: row.returnedAmount,
  };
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
  const [submitting, setSubmitting] = React.useState(false);
  const [draftStatus, setDraftStatus] = React.useState<
    "idle" | "saving" | "saved" | "error"
  >("idle");
  const [draftTime, setDraftTime] = React.useState<string | null>(null);

  const [undoBanner, setUndoBanner] = React.useState<{
    batchId: string;
    insertedCount: number;
    totalAmount: number;
    secondsLeft: number;
  } | null>(null);

  const replaceTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(
    null
  );
  const patchTimersRef = React.useRef<
    Map<string, ReturnType<typeof setTimeout>>
  >(new Map());
  const pendingChangesRef = React.useRef<
    Map<string, Partial<Omit<BulkDraftItemDTO, "rowId">>>
  >(new Map());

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
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  React.useEffect(() => {
    document.documentElement.setAttribute("data-theme", settings.theme);
  }, [settings.theme]);

  // Load saved draft from MongoDB on mount
  React.useEffect(() => {
    if (!authenticated) return;
    void fetch("/api/bulk-draft", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: {
            draft?: {
              defaultBook: "1" | "2";
              defaultPage: string;
              items: BulkDraftItemDTO[];
              updatedAt: string | null;
            };
          } | null
        ) => {
          if (!data?.draft) return;
          setDefaultBook(data.draft.defaultBook === "2" ? "2" : "1");
          setDefaultPage(data.draft.defaultPage || "1");
          if (data.draft.items.length > 0) {
            const validated = data.draft.items.map(validateStagedRow);
            setRows(validated);
            setRawJson(serializeRowsToJson(validated));
            setDraftStatus("saved");
            if (data.draft.updatedAt) {
              setDraftTime(
                new Date(data.draft.updatedAt).toLocaleTimeString([], {
                  hour: "2-digit",
                  minute: "2-digit",
                })
              );
            }
          }
        }
      )
      .catch(() => {});
  }, [authenticated]);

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

  const markSavedNow = (iso?: string) => {
    setDraftStatus("saved");
    const d = iso ? new Date(iso) : new Date();
    setDraftTime(
      d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    );
  };

  // Full draft replace on DB (only on initial paste)
  const scheduleDbReplace = React.useCallback(
    (nextRows: StagedRow[], nextBook: "1" | "2", nextPage: string) => {
      if (replaceTimerRef.current) clearTimeout(replaceTimerRef.current);
      setDraftStatus("saving");

      replaceTimerRef.current = setTimeout(async () => {
        try {
          const items = nextRows.map((r) =>
            BulkDraftItemSchema.parse(toDraftItemDTO(r))
          );
          const payload = BulkDraftReplaceSchema.parse({
            defaultBook: nextBook,
            defaultPage: nextPage || "1",
            items,
          });
          const res = await fetch("/api/bulk-draft", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          });
          if (!res.ok) {
            setDraftStatus("error");
            return;
          }
          const data = (await res.json()) as {
            draft?: { updatedAt?: string };
          };
          markSavedNow(data.draft?.updatedAt);
        } catch {
          setDraftStatus("error");
        }
      }, 350);
    },
    []
  );

  // Minimal PATCH for single-row field edits
  const scheduleDbItemPatch = React.useCallback(
    (
      rowId: string,
      fieldChanges: Partial<Omit<BulkDraftItemDTO, "rowId">>
    ) => {
      const existingChanges = pendingChangesRef.current.get(rowId) ?? {};
      pendingChangesRef.current.set(rowId, {
        ...existingChanges,
        ...fieldChanges,
      });

      const prevTimer = patchTimersRef.current.get(rowId);
      if (prevTimer) clearTimeout(prevTimer);

      setDraftStatus("saving");
      const timer = setTimeout(async () => {
        const changes = pendingChangesRef.current.get(rowId);
        pendingChangesRef.current.delete(rowId);
        patchTimersRef.current.delete(rowId);
        if (!changes || Object.keys(changes).length === 0) return;

        try {
          const patchPayload = BulkDraftPatchSchema.parse({
            updateItem: { rowId, changes },
          });
          const res = await fetch("/api/bulk-draft", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(patchPayload),
          });
          if (!res.ok) {
            setDraftStatus("error");
            return;
          }
          const data = (await res.json()) as { updatedAt?: string };
          markSavedNow(data.updatedAt);
        } catch {
          setDraftStatus("error");
        }
      }, 350);

      patchTimersRef.current.set(rowId, timer);
    },
    []
  );

  const clearDbDraft = React.useCallback(async () => {
    if (replaceTimerRef.current) clearTimeout(replaceTimerRef.current);
    for (const t of patchTimersRef.current.values()) clearTimeout(t);
    patchTimersRef.current.clear();
    pendingChangesRef.current.clear();

    try {
      await fetch("/api/bulk-draft", { method: "DELETE" });
    } catch {
      // Ignore
    }
    setDraftStatus("idle");
    setDraftTime(null);
  }, []);

  const parsePastedJson = React.useCallback(
    (text: string, bookOverride: "1" | "2", pageOverrideStr: string) => {
      setRawJson(text);
      setParseError(null);

      const trimmed = text.trim();
      if (!trimmed) {
        setRows([]);
        void clearDbDraft();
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
          name: (typeof obj.name === "string" ? obj.name : String(obj.name ?? "")).slice(0, 120),
          address: (
            typeof obj.address === "string"
              ? obj.address
              : String(obj.address ?? "")
          ).slice(0, 200),
          amount:
            obj.amount !== undefined && obj.amount !== null
              ? String(obj.amount).slice(0, 20)
              : "",
          bookNumber: resolvedBook.slice(0, 4),
          pageNumber: resolvedPage.slice(0, 10),
          remarks: (
            typeof obj.remarks === "string"
              ? obj.remarks
              : String(obj.remarks ?? "")
          ).slice(0, 300),
          returned: Boolean(obj.returned),
          returnedAmount:
            obj.returnedAmount !== undefined && obj.returnedAmount !== null
              ? String(obj.returnedAmount).slice(0, 20)
              : "0",
        });
      });

      const syncedJson = serializeRowsToJson(staged);
      setRows(staged);
      setRawJson(syncedJson);
      scheduleDbReplace(staged, bookOverride, pageOverrideStr);
    },
    [clearDbDraft, scheduleDbReplace]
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

  // Two-way sync + minimal PATCH to DB
  const updateRowField = (
    rowId: string,
    field: keyof Omit<BulkDraftItemDTO, "rowId">,
    value: string | boolean
  ) => {
    const fieldChanges: Partial<Omit<BulkDraftItemDTO, "rowId">> = {
      [field]: value,
    };

    setRows((prev) => {
      const nextRows = prev.map((r) => {
        if (r.rowId !== rowId) return r;
        const nextRow = { ...r, [field]: value };
        if (
          field === "returned" &&
          value === true &&
          (nextRow.returnedAmount === "" || nextRow.returnedAmount === "0")
        ) {
          const fallbackAmt = nextRow.amount || "0";
          nextRow.returnedAmount = fallbackAmt;
          fieldChanges.returnedAmount = fallbackAmt;
        }
        return validateStagedRow(nextRow);
      });
      setRawJson(serializeRowsToJson(nextRows));
      return nextRows;
    });

    scheduleDbItemPatch(rowId, fieldChanges);
  };

  const handleDeleteRow = (rowId: string) => {
    setRows((prev) => {
      const nextRows = prev.filter((r) => r.rowId !== rowId);
      setRawJson(serializeRowsToJson(nextRows));
      return nextRows;
    });

    setDraftStatus("saving");
    void fetch("/api/bulk-draft", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ removeRowId: rowId }),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { updatedAt?: string } | null) => {
        if (data) markSavedNow(data.updatedAt);
        else setDraftStatus("error");
      })
      .catch(() => setDraftStatus("error"));
  };

  const handleClearDraft = () => {
    setRawJson("");
    setRows([]);
    setParseError(null);
    void clearDbDraft();
  };

  const invalidRows = rows.filter((r) => !r.validData);
  const validItems = rows
    .map((r) => r.validData)
    .filter((v): v is TransactionInput => v !== null);
  const batchTotal = validItems.reduce((sum, item) => sum + item.amount, 0);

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
        return;
      }
      verifiedItems.push(check.data);
    }

    const payload = JSON.stringify({ items: verifiedItems });
    if (new Blob([payload]).size > MAX_BULK_BYTES) {
      setParseError(
        "Batch exceeds 512 KB size limit. Split into smaller batches."
      );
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
      await clearDbDraft();
      setUndoBanner({
        batchId: data.batchId,
        insertedCount: data.insertedCount,
        totalAmount: data.totalAmount,
        secondsLeft: 30,
      });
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
    }
  };

  if (!authenticated) {
    return <PinLockScreen onUnlocked={() => setAuthenticated(true)} />;
  }

  return (
    <div className="min-h-dvh bg-[var(--bg-page)] pb-28 md:pb-12">
      {/* Top Sticky Header with DB Draft Status */}
      <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-page)]/92 backdrop-blur-md">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <Link
              href="/"
              aria-label="Back to Ledger"
              className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)] hover:bg-[var(--bg-muted)]"
            >
              <ArrowLeft className="h-5 w-5" />
            </Link>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="truncate text-lg font-bold tracking-tight text-[var(--text-primary)]">
                  Bulk Import
                </h1>
                {draftStatus !== "idle" && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-muted)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
                    <Cloud className="h-3 w-3 text-[var(--accent-primary)]" />
                    {draftStatus === "saving"
                      ? "Saving to DB..."
                      : draftStatus === "error"
                        ? "Sync failed"
                        : draftTime
                          ? `Saved to DB · ${draftTime}`
                          : "Saved to DB"}
                  </span>
                )}
              </div>
              <p className="truncate text-[11px] text-[var(--text-secondary)]">
                DB-synced draft · edits patch minimally & sync JSON
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {rows.length > 0 && (
              <Button
                type="button"
                size="sm"
                disabled={invalidRows.length > 0 || submitting}
                onClick={() => void handleCommit()}
                className="hidden sm:inline-flex"
              >
                <Upload className="h-4 w-4" />
                {submitting
                  ? "Saving..."
                  : `Save ${validItems.length} ${validItems.length === 1 ? "Entry" : "Entries"}`}
              </Button>
            )}
            <Link
              href="/"
              className="hidden min-h-11 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-muted)] md:inline-flex"
            >
              <BookOpen className="h-4 w-4" />
              Ledger
            </Link>
            <Link
              href="/profile"
              className="hidden min-h-11 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-muted)] md:inline-flex"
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

        {/* Paste JSON Area */}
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

          <div className="space-y-2">
            <textarea
              value={rawJson}
              onChange={(e) =>
                parsePastedJson(e.target.value, defaultBook, defaultPage)
              }
              rows={4}
              placeholder='Paste JSON array here, e.g. [{"name":"Rajan Nair","address":"Sreeragam","amount":1001,"bookNumber":1,"pageNumber":4,"remarks":"","returned":false}]'
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/40 p-3 font-mono text-xs text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]/40"
            />

            {(rows.length > 0 || rawJson.trim()) && (
              <div className="flex items-center justify-between text-xs">
                <span className="text-[var(--text-secondary)]">
                  Editing cards below patches DB draft & updates JSON
                </span>
                <button
                  type="button"
                  onClick={handleClearDraft}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 font-medium text-red-600 hover:bg-red-500/10 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Clear Draft
                </button>
              </div>
            )}
          </div>

          {parseError && (
            <div className="flex items-center gap-2 rounded-xl bg-red-500/10 px-3 py-2 text-xs font-medium text-red-600 dark:text-red-400">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{parseError}</span>
            </div>
          )}
        </section>

        {/* Direct Inline Editable Preview Cards */}
        {rows.length > 0 && (
          <section className="space-y-3">
            {/* Sticky Summary & Save Bar */}
            <div className="sticky top-[68px] z-20 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)]/95 px-4 py-3 shadow-sm backdrop-blur-md">
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <span className="font-semibold text-[var(--text-primary)]">
                  {rows.length} {rows.length === 1 ? "entry" : "entries"}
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
                    {invalidRows.length === 1 ? "mistake" : "mistakes"}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 px-2.5 py-0.5 font-semibold text-emerald-600 dark:text-emerald-400">
                    <CheckCircle2 className="h-3 w-3" />
                    Ready
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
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

                <Button
                  type="button"
                  size="sm"
                  disabled={invalidRows.length > 0 || submitting}
                  onClick={() => void handleCommit()}
                >
                  <Upload className="h-3.5 w-3.5" />
                  {submitting ? "Saving..." : `Save (${validItems.length})`}
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {visibleRows.map((row) => {
                const hasError = !row.validData;

                return (
                  <div
                    key={row.rowId}
                    className={`space-y-2.5 rounded-2xl border p-3.5 ${
                      hasError
                        ? "border-red-500/60 bg-red-500/5"
                        : "border-[var(--border-subtle)] bg-[var(--bg-card)]"
                    }`}
                  >
                    <div className="flex items-start gap-2">
                      <div className="flex-1 space-y-1">
                        <input
                          value={row.name}
                          onChange={(e) =>
                            updateRowField(row.rowId, "name", e.target.value)
                          }
                          placeholder="Name *"
                          maxLength={120}
                          className={`min-h-9 w-full rounded-xl border px-3 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]/40 ${
                            row.errors.name
                              ? "border-red-500 bg-red-500/10 text-red-700 dark:text-red-300"
                              : "border-[var(--border-subtle)] bg-[var(--bg-muted)]/40 text-[var(--text-primary)]"
                          }`}
                        />
                        {row.errors.name && (
                          <p className="text-[11px] font-medium text-red-600 dark:text-red-400">
                            {row.errors.name}
                          </p>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => handleDeleteRow(row.rowId)}
                        aria-label="Remove row"
                        className="flex min-h-9 min-w-9 items-center justify-center rounded-xl text-[var(--text-secondary)] hover:bg-red-500/10 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    <input
                      value={row.address}
                      onChange={(e) =>
                        updateRowField(row.rowId, "address", e.target.value)
                      }
                      placeholder="House name / place"
                      maxLength={200}
                      className={`min-h-9 w-full rounded-xl border px-3 text-xs focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]/40 ${
                        row.errors.address
                          ? "border-red-500 bg-red-500/10"
                          : "border-[var(--border-subtle)] bg-[var(--bg-muted)]/30 text-[var(--text-primary)]"
                      }`}
                    />

                    <div className="grid grid-cols-3 gap-2">
                      <div className="space-y-0.5">
                        <span className="text-[10px] font-medium uppercase text-[var(--text-secondary)]">
                          Amount (₹) *
                        </span>
                        <input
                          type="number"
                          inputMode="numeric"
                          min={0}
                          value={row.amount}
                          onChange={(e) =>
                            updateRowField(row.rowId, "amount", e.target.value)
                          }
                          className={`min-h-9 w-full rounded-xl border px-2.5 text-xs font-bold tabular-nums focus:outline-none ${
                            row.errors.amount
                              ? "border-red-500 bg-red-500/10 text-red-700 dark:text-red-300"
                              : "border-[var(--border-subtle)] bg-[var(--bg-muted)]/40 text-[var(--text-primary)]"
                          }`}
                        />
                      </div>

                      <div className="space-y-0.5">
                        <span className="text-[10px] font-medium uppercase text-[var(--text-secondary)]">
                          Book *
                        </span>
                        <div className="flex min-h-9 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/30 p-0.5">
                          {(["1", "2"] as const).map((b) => (
                            <button
                              key={b}
                              type="button"
                              onClick={() =>
                                updateRowField(row.rowId, "bookNumber", b)
                              }
                              className={`flex-1 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                                row.bookNumber === b
                                  ? "bg-[var(--accent-primary)] text-[var(--accent-primary-fg)]"
                                  : "text-[var(--text-secondary)]"
                              }`}
                            >
                              B{b}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="space-y-0.5">
                        <span className="text-[10px] font-medium uppercase text-[var(--text-secondary)]">
                          Page # *
                        </span>
                        <input
                          type="number"
                          inputMode="numeric"
                          min={1}
                          value={row.pageNumber}
                          onChange={(e) =>
                            updateRowField(
                              row.rowId,
                              "pageNumber",
                              e.target.value
                            )
                          }
                          className={`min-h-9 w-full rounded-xl border px-2.5 text-xs tabular-nums focus:outline-none ${
                            row.errors.pageNumber
                              ? "border-red-500 bg-red-500/10 text-red-700 dark:text-red-300"
                              : "border-[var(--border-subtle)] bg-[var(--bg-muted)]/40 text-[var(--text-primary)]"
                          }`}
                        />
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <input
                        value={row.remarks}
                        onChange={(e) =>
                          updateRowField(row.rowId, "remarks", e.target.value)
                        }
                        placeholder="Remarks"
                        maxLength={300}
                        className="min-h-9 flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/30 px-3 text-xs text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]/40"
                      />

                      <button
                        type="button"
                        onClick={() =>
                          updateRowField(row.rowId, "returned", !row.returned)
                        }
                        className="min-h-9 shrink-0 rounded-xl border border-[var(--border-subtle)] px-2.5 text-[11px] font-semibold transition cursor-pointer"
                        style={
                          row.returned
                            ? {
                                backgroundColor: settings.returnedYesColor,
                                color: "#ffffff",
                                borderColor: "transparent",
                              }
                            : {
                                color: settings.returnedNoColor,
                              }
                        }
                      >
                        {row.returned ? "Returned" : "Pending"}
                      </button>
                    </div>

                    {row.returned && (
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] text-[var(--text-secondary)]">
                          Returned ₹:
                        </span>
                        <input
                          type="number"
                          inputMode="numeric"
                          min={0}
                          value={row.returnedAmount}
                          onChange={(e) =>
                            updateRowField(
                              row.rowId,
                              "returnedAmount",
                              e.target.value
                            )
                          }
                          className="min-h-8 w-28 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-muted)]/40 px-2.5 text-xs font-semibold tabular-nums text-[var(--text-primary)]"
                        />
                      </div>
                    )}
                  </div>
                );
              })}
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
    </div>
  );
}
