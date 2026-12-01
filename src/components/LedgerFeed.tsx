"use client";

import * as React from "react";
import { BookOpen, Check, Clock, Pencil } from "lucide-react";
import { formatCurrency, hexToRgba } from "@/lib/format";
import type { LedgerSettings } from "@/lib/validation";
import type { TransactionDTO } from "@/types/ledger";

interface LedgerFeedProps {
  items: TransactionDTO[];
  loading: boolean;
  settings: LedgerSettings;
  onTapStatus: (tx: TransactionDTO) => void;
  onTapEdit: (tx: TransactionDTO) => void;
}

export function LedgerFeed({
  items,
  loading,
  settings,
  onTapStatus,
  onTapEdit,
}: LedgerFeedProps) {
  const isCompact = settings.density === "compact";

  if (loading && items.length === 0) {
    return (
      <div className="space-y-2.5">
        {Array.from({ length: 5 }).map((_, i) => (
          <div
            key={i}
            className="h-20 animate-pulse rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)]"
          />
        ))}
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-card)] px-6 py-12 text-center">
        <BookOpen className="h-8 w-8 text-[var(--text-secondary)]/60" />
        <p className="mt-3 text-sm font-medium text-[var(--text-primary)]">
          No kuri entries found
        </p>
        <p className="mt-1 text-xs text-[var(--text-secondary)]">
          Add an entry manually or use Bulk JSON Paste to digitize notebook pages.
        </p>
      </div>
    );
  }

  return (
    <>
      {/* Mobile Card List */}
      <div className="space-y-2 md:hidden">
        {items.map((tx) => {
          const badgeColor = tx.returned
            ? settings.returnedYesColor
            : settings.returnedNoColor;

          return (
            <article
              key={tx.id}
              className={`rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] transition ${
                isCompact ? "p-3" : "p-4"
              }`}
              style={{ borderLeftWidth: 4, borderLeftColor: badgeColor }}
            >
              <div className="flex items-start justify-between gap-3">
                <button
                  type="button"
                  onClick={() => onTapEdit(tx)}
                  className="min-w-0 flex-1 text-left cursor-pointer"
                >
                  <div className="flex items-center gap-2">
                    <h3 className="truncate text-sm font-semibold text-[var(--text-primary)]">
                      {tx.name}
                    </h3>
                    <span className="shrink-0 rounded-md bg-[var(--bg-muted)] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[var(--text-secondary)]">
                      B{tx.bookNumber}·p.{tx.pageNumber}
                    </span>
                  </div>

                  {settings.showAddress && tx.address && (
                    <p className="mt-0.5 truncate text-xs text-[var(--text-secondary)]">
                      {tx.address}
                    </p>
                  )}

                  {settings.showRemarks && tx.remarks && (
                    <p className="mt-1 line-clamp-2 text-[11px] italic text-[var(--text-secondary)]/90">
                      {tx.remarks}
                    </p>
                  )}
                </button>

                <div className="flex shrink-0 flex-col items-end gap-1.5">
                  <span className="text-base font-bold tabular-nums text-[var(--text-primary)]">
                    {formatCurrency(tx.amount, settings.currencyFormat)}
                  </span>

                  <button
                    type="button"
                    onClick={() => onTapStatus(tx)}
                    className="inline-flex min-h-8 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition active:scale-95 cursor-pointer"
                    style={{
                      backgroundColor: hexToRgba(badgeColor, 0.14),
                      color: badgeColor,
                    }}
                  >
                    {tx.returned ? (
                      <>
                        <Check className="h-3 w-3" />
                        {tx.returnedAmount > 0
                          ? `Yes · ${formatCurrency(tx.returnedAmount, settings.currencyFormat)}`
                          : "Yes · Returned"}
                      </>
                    ) : (
                      <>
                        <Clock className="h-3 w-3" />
                        No · Pending
                      </>
                    )}
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {/* Desktop Clean Table */}
      <div className="hidden overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] md:block">
        <table className="w-full border-collapse text-left text-sm">
          <thead className="border-b border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 text-xs font-medium uppercase tracking-wider text-[var(--text-secondary)]">
            <tr>
              <th className="w-24 px-4 py-3">Book / Pg</th>
              <th className="px-4 py-3">Name & House</th>
              <th className="px-4 py-3">Remarks</th>
              <th className="px-4 py-3 text-right">Amount</th>
              <th className="w-40 px-4 py-3">Status</th>
              <th className="w-14 px-3 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-subtle)]">
            {items.map((tx) => {
              const badgeColor = tx.returned
                ? settings.returnedYesColor
                : settings.returnedNoColor;

              return (
                <tr
                  key={tx.id}
                  className="transition hover:bg-[var(--bg-muted)]/30"
                >
                  <td
                    className={`px-4 font-mono text-xs text-[var(--text-secondary)] ${
                      isCompact ? "py-2" : "py-3.5"
                    }`}
                    style={{
                      borderLeftWidth: 4,
                      borderLeftColor: badgeColor,
                    }}
                  >
                    B{tx.bookNumber} · #{tx.pageNumber}
                  </td>
                  <td className={isCompact ? "px-4 py-2" : "px-4 py-3.5"}>
                    <p className="font-semibold text-[var(--text-primary)]">
                      {tx.name}
                    </p>
                    {tx.address && (
                      <p className="text-xs text-[var(--text-secondary)]">
                        {tx.address}
                      </p>
                    )}
                  </td>
                  <td
                    className={`max-w-xs truncate text-xs text-[var(--text-secondary)] ${
                      isCompact ? "px-4 py-2" : "px-4 py-3.5"
                    }`}
                  >
                    {tx.remarks || "—"}
                  </td>
                  <td
                    className={`px-4 text-right font-bold tabular-nums text-[var(--text-primary)] ${
                      isCompact ? "py-2" : "py-3.5"
                    }`}
                  >
                    {formatCurrency(tx.amount, settings.currencyFormat)}
                  </td>
                  <td className={isCompact ? "px-4 py-2" : "px-4 py-3.5"}>
                    <button
                      type="button"
                      onClick={() => onTapStatus(tx)}
                      className="inline-flex min-h-8 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition hover:opacity-85 cursor-pointer"
                      style={{
                        backgroundColor: hexToRgba(badgeColor, 0.14),
                        color: badgeColor,
                      }}
                    >
                      {tx.returned ? (
                        <>
                          <Check className="h-3.5 w-3.5" />
                          {tx.returnedAmount > 0
                            ? `Yes · ${formatCurrency(tx.returnedAmount, settings.currencyFormat)}`
                            : "Yes · Returned"}
                        </>
                      ) : (
                        <>
                          <Clock className="h-3.5 w-3.5" />
                          No · Pending
                        </>
                      )}
                    </button>
                  </td>
                  <td className="px-3 text-right">
                    <button
                      type="button"
                      onClick={() => onTapEdit(tx)}
                      aria-label={`Edit ${tx.name}`}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
