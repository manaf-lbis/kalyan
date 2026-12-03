"use client";

import * as React from "react";
import { CheckCircle2, CopyCheck, RefreshCw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { formatCurrency } from "@/lib/format";
import type { LedgerSettings } from "@/lib/validation";
import type { DuplicateGroupDTO } from "@/types/ledger";

interface DuplicatesPanelProps {
  settings: LedgerSettings;
  onCleaned: () => void;
}

export function DuplicatesPanel({ settings, onCleaned }: DuplicatesPanelProps) {
  const [groups, setGroups] = React.useState<DuplicateGroupDTO[]>([]);
  const [markedIds, setMarkedIds] = React.useState<Set<string>>(new Set());
  const [scanning, setScanning] = React.useState(true);
  const [deleting, setDeleting] = React.useState(false);
  const [confirmIds, setConfirmIds] = React.useState<string[] | null>(null);
  const [statusMsg, setStatusMsg] = React.useState<string | null>(null);

  const scanDuplicates = React.useCallback(async () => {
    setScanning(true);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/transactions/dedupe", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as { groups?: DuplicateGroupDTO[] };
      const found = data.groups ?? [];
      setGroups(found);

      // Auto-mark only the duplicate copy (e.g. 2nd of 2) for quick delete
      const autoMarked = new Set<string>();
      for (const g of found) {
        for (const id of g.suggestedDeleteIds) {
          autoMarked.add(id);
        }
      }
      setMarkedIds(autoMarked);
    } catch {
      setStatusMsg("Failed to scan for duplicates.");
    } finally {
      setScanning(false);
    }
  }, []);

  React.useEffect(() => {
    const timer = setTimeout(() => {
      void scanDuplicates();
    }, 0);
    return () => clearTimeout(timer);
  }, [scanDuplicates]);

  const toggleMark = (group: DuplicateGroupDTO, id: string) => {
    setMarkedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        // Ensure at least 1 copy in the group remains unmarked (kept)
        const otherUnmarked = group.items.some(
          (item) => item.id !== id && !next.has(item.id)
        );
        if (otherUnmarked) {
          next.add(id);
        }
      }
      return next;
    });
  };

  const handleConfirmDelete = async () => {
    if (!confirmIds || confirmIds.length === 0) return;
    setDeleting(true);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/transactions/dedupe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: confirmIds }),
      });
      if (!res.ok) {
        setStatusMsg("Failed to remove duplicates.");
        return;
      }
      const data = (await res.json()) as { removedCount: number };
      setStatusMsg(
        `Soft-deleted ${data.removedCount} duplicate ${
          data.removedCount === 1 ? "entry" : "entries"
        }.`
      );
      setConfirmIds(null);
      await scanDuplicates();
      onCleaned();
    } catch {
      setStatusMsg("Network error while deleting.");
    } finally {
      setDeleting(false);
    }
  };

  const markedList = Array.from(markedIds);

  return (
    <section className="space-y-3.5 rounded-2xl border border-[var(--border-subtle)]/80 bg-[color-mix(in_srgb,var(--bg-card)_78%,transparent)] p-4 backdrop-blur-md sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent-primary)]/12 text-[var(--accent-primary)]">
            <CopyCheck className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Find & Remove Duplicates
            </h2>
            <p className="text-[11px] text-[var(--text-secondary)]">
              Auto-detects duplicate copies & marks 1 of 2 for quick delete
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={scanning}
            onClick={() => void scanDuplicates()}
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${scanning ? "animate-spin" : ""}`}
            />
            Scan
          </Button>
          {markedList.length > 0 && (
            <Button
              type="button"
              variant="danger"
              size="sm"
              disabled={deleting}
              onClick={() => setConfirmIds(markedList)}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete Marked ({markedList.length})
            </Button>
          )}
        </div>
      </div>

      {statusMsg && (
        <p className="rounded-xl bg-[var(--bg-muted)] px-3 py-2 text-xs font-medium text-[var(--text-primary)]">
          {statusMsg}
        </p>
      )}

      {scanning ? (
        <div className="space-y-2">
          <div className="h-16 animate-pulse rounded-xl bg-[var(--bg-muted)]/70" />
          <div className="h-16 animate-pulse rounded-xl bg-[var(--bg-muted)]/70" />
        </div>
      ) : groups.length === 0 ? (
        <div className="flex items-center gap-2 rounded-xl border border-dashed border-[var(--border-subtle)] px-3.5 py-4 text-xs text-[var(--text-secondary)]">
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          <span>No duplicate entries found in your ledger.</span>
        </div>
      ) : (
        <div className="space-y-2.5">
          {groups.map((group) => {
            const first = group.items[0];
            return (
              <div
                key={group.groupKey}
                className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)]/90 p-3"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-[var(--text-primary)]">
                      {first.name}{" "}
                      <span className="font-mono text-[10px] text-[var(--text-secondary)]">
                        B{first.bookNumber}·p.{first.pageNumber}
                      </span>
                    </p>
                    {first.address && (
                      <p className="truncate text-[11px] text-[var(--text-secondary)]">
                        {first.address}
                      </p>
                    )}
                  </div>
                  <span className="shrink-0 font-bold tabular-nums text-[var(--text-primary)]">
                    {formatCurrency(first.amount, settings.currencyFormat)}
                  </span>
                </div>

                <div className="space-y-1.5">
                  {group.items.map((item, idx) => {
                    const isMarked = markedIds.has(item.id);
                    return (
                      <div
                        key={item.id}
                        className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-[11px] ${
                          isMarked
                            ? "border-red-500/40 bg-red-500/5"
                            : "border-[var(--border-subtle)]/70 bg-[var(--bg-muted)]/40"
                        }`}
                      >
                        <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2">
                          <input
                            type="checkbox"
                            checked={isMarked}
                            onChange={() => toggleMark(group, item.id)}
                            className="h-4 w-4 accent-red-600"
                          />
                          <span className="font-semibold text-[var(--text-primary)]">
                            Copy #{idx + 1}
                          </span>
                          <span className="truncate text-[var(--text-secondary)]">
                            · {item.returned ? "Returned" : "Pending"} ·{" "}
                            {new Date(item.createdAt).toLocaleDateString()}
                          </span>
                        </label>

                        {isMarked ? (
                          <button
                            type="button"
                            onClick={() => setConfirmIds([item.id])}
                            className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-red-600 px-2 py-1 text-[10px] font-semibold text-white hover:bg-red-700 cursor-pointer"
                          >
                            <Trash2 className="h-3 w-3" />
                            Quick Delete
                          </button>
                        ) : (
                          <span className="shrink-0 rounded-full bg-emerald-500/12 px-2 py-0.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                            Keep
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={confirmIds !== null}
        title="Delete Duplicate Copy?"
        description={`Soft-delete ${confirmIds?.length ?? 0} marked duplicate ${
          confirmIds?.length === 1 ? "entry" : "entries"
        }? The kept copy will remain untouched.`}
        confirmLabel="Yes, Delete"
        variant="danger"
        busy={deleting}
        onCancel={() => setConfirmIds(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </section>
  );
}
