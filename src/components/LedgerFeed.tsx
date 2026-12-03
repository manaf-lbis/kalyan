"use client";

import * as React from "react";
import {
  BookOpen,
  Check,
  ChevronRight,
  Clock,
  MapPin,
  MessageSquareText,
} from "lucide-react";
import { formatCurrency, hexToRgba } from "@/lib/format";
import type { LedgerSettings } from "@/lib/validation";
import type { TransactionDTO } from "@/types/ledger";

interface LedgerFeedProps {
  items: TransactionDTO[];
  loading: boolean;
  loadingMore: boolean;
  hasMore: boolean;
  totalMatching: number;
  settings: LedgerSettings;
  onTapStatus: (tx: TransactionDTO) => void;
  onTapEdit: (tx: TransactionDTO) => void;
  onLoadMore: () => void;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function LedgerFeed({
  items,
  loading,
  loadingMore,
  hasMore,
  totalMatching,
  settings,
  onTapStatus,
  onTapEdit,
  onLoadMore,
}: LedgerFeedProps) {
  const isCompact = settings.density === "compact";
  const sentinelRef = React.useRef<HTMLDivElement | null>(null);
  const longPressTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(
    null
  );
  const touchStartPosRef = React.useRef<{ x: number; y: number } | null>(null);

  const cancelLongPress = React.useCallback(() => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    touchStartPosRef.current = null;
  }, []);

  const handleMobileTouchStart = React.useCallback(
    (tx: TransactionDTO, e: React.TouchEvent) => {
      cancelLongPress();
      const touch = e.touches[0];
      if (!touch) return;
      touchStartPosRef.current = { x: touch.clientX, y: touch.clientY };
      longPressTimerRef.current = setTimeout(() => {
        longPressTimerRef.current = null;
        if (typeof navigator !== "undefined" && "vibrate" in navigator) {
          navigator.vibrate(15);
        }
        onTapEdit(tx);
      }, 450);
    },
    [cancelLongPress, onTapEdit]
  );

  const handleMobileTouchMove = React.useCallback(
    (e: React.TouchEvent) => {
      const start = touchStartPosRef.current;
      const touch = e.touches[0];
      if (!start || !touch) return;
      if (
        Math.abs(touch.clientX - start.x) > 10 ||
        Math.abs(touch.clientY - start.y) > 10
      ) {
        cancelLongPress();
      }
    },
    [cancelLongPress]
  );

  React.useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !hasMore || loading || loadingMore) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          onLoadMore();
        }
      },
      { rootMargin: "240px" }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMore, loading, loadingMore, onLoadMore]);

  if (loading && items.length === 0) {
    return (
      <div className="space-y-2.5">
        {Array.from({ length: 5 }).map((_, i) => (
          <div
            key={i}
            className="h-24 animate-pulse rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)]"
          />
        ))}
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-card)] px-6 py-14 text-center">
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--bg-muted)] text-[var(--text-secondary)]">
          <BookOpen className="h-6 w-6" />
        </span>
        <p className="mt-3.5 text-sm font-semibold text-[var(--text-primary)]">
          No kuri entries found
        </p>
        <p className="mt-1 max-w-xs text-xs text-[var(--text-secondary)]">
          Try clearing your filters, tap Add Entry below, or open Profile to bulk
          import notebook pages.
        </p>
      </div>
    );
  }

  return (
    <>
      {/* Mobile Long-Press Card List */}
      <div className="space-y-2.5 md:hidden">
        {items.map((tx) => {
          const badgeColor = tx.returned
            ? settings.returnedYesColor
            : settings.returnedNoColor;

          return (
            <div
              key={tx.id}
              onTouchStart={(e) => handleMobileTouchStart(tx, e)}
              onTouchMove={handleMobileTouchMove}
              onTouchEnd={cancelLongPress}
              onTouchCancel={cancelLongPress}
              onContextMenu={(e) => e.preventDefault()}
              className={`group relative select-none overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] transition-all active:scale-[0.99] ${
                isCompact ? "p-3" : "p-3.5"
              }`}
            >
              {/* Top Row: Avatar + Name + Book/Page + Amount */}
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                  <span
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[11px] font-bold tracking-wide"
                    style={{
                      backgroundColor: hexToRgba(badgeColor, 0.12),
                      color: badgeColor,
                    }}
                  >
                    {getInitials(tx.name)}
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <h3 className="truncate text-sm font-semibold tracking-tight text-[var(--text-primary)]">
                        {tx.name}
                      </h3>
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                      <span className="rounded-md bg-[var(--bg-muted)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--text-secondary)]">
                        B{tx.bookNumber}·p.{tx.pageNumber}
                      </span>
                      {settings.showAddress && tx.address && (
                        <span className="flex min-w-0 items-center gap-1 truncate">
                          <MapPin className="h-3 w-3 shrink-0 opacity-70" />
                          <span className="truncate">{tx.address}</span>
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 flex-col items-end">
                  <span className="text-base font-bold tracking-tight tabular-nums text-[var(--text-primary)]">
                    {formatCurrency(tx.amount, settings.currencyFormat)}
                  </span>
                </div>
              </div>

              {/* Bottom Row: Remarks + 1-Tap Status Pill */}
              <div
                className={`flex items-center justify-between gap-2 ${
                  isCompact ? "mt-2.5" : "mt-3 pt-2.5 border-t border-[var(--border-subtle)]/60"
                }`}
              >
                <div className="min-w-0 flex-1">
                  {settings.showRemarks && tx.remarks ? (
                    <p className="flex items-center gap-1.5 truncate text-[11px] text-[var(--text-secondary)]">
                      <MessageSquareText className="h-3 w-3 shrink-0 opacity-70" />
                      <span className="truncate">{tx.remarks}</span>
                    </p>
                  ) : (
                    <span className="inline-flex items-center gap-0.5 text-[11px] text-[var(--text-secondary)]/70">
                      Hold card to edit
                      <ChevronRight className="h-3 w-3" />
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onTouchStart={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    onTapStatus(tx);
                  }}
                  className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition active:scale-95 cursor-pointer"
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
          );
        })}
      </div>

      {/* Desktop Clickable Table */}
      <div className="hidden overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] md:block">
        <table className="w-full border-collapse text-left text-sm">
          <thead className="border-b border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 text-xs font-medium uppercase tracking-wider text-[var(--text-secondary)]">
            <tr>
              <th className="w-28 px-4 py-3">Book / Pg</th>
              <th className="px-4 py-3">Name & House</th>
              <th className="px-4 py-3">Remarks</th>
              <th className="px-4 py-3 text-right">Amount</th>
              <th className="w-44 px-4 py-3">Status</th>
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
                  onClick={() => onTapEdit(tx)}
                  className="cursor-pointer transition hover:bg-[var(--bg-muted)]/40"
                >
                  <td
                    className={`px-4 font-mono text-xs text-[var(--text-secondary)] ${
                      isCompact ? "py-2.5" : "py-3.5"
                    }`}
                    style={{
                      borderLeftWidth: 4,
                      borderLeftColor: badgeColor,
                    }}
                  >
                    B{tx.bookNumber} · #{tx.pageNumber}
                  </td>
                  <td className={isCompact ? "px-4 py-2.5" : "px-4 py-3.5"}>
                    <div className="flex items-center gap-2.5">
                      <span
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[11px] font-bold"
                        style={{
                          backgroundColor: hexToRgba(badgeColor, 0.12),
                          color: badgeColor,
                        }}
                      >
                        {getInitials(tx.name)}
                      </span>
                      <div className="min-w-0">
                        <p className="font-semibold text-[var(--text-primary)]">
                          {tx.name}
                        </p>
                        {tx.address && (
                          <p className="text-xs text-[var(--text-secondary)]">
                            {tx.address}
                          </p>
                        )}
                      </div>
                    </div>
                  </td>
                  <td
                    className={`max-w-xs truncate text-xs text-[var(--text-secondary)] ${
                      isCompact ? "px-4 py-2.5" : "px-4 py-3.5"
                    }`}
                  >
                    {tx.remarks || "—"}
                  </td>
                  <td
                    className={`px-4 text-right font-bold tabular-nums text-[var(--text-primary)] ${
                      isCompact ? "py-2.5" : "py-3.5"
                    }`}
                  >
                    {formatCurrency(tx.amount, settings.currencyFormat)}
                  </td>
                  <td className={isCompact ? "px-4 py-2.5" : "px-4 py-3.5"}>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onTapStatus(tx);
                      }}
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
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Infinite Scroll Sentinel & Pagination Footer */}
      <div ref={sentinelRef} className="flex flex-col items-center py-4">
        {loadingMore && (
          <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-[var(--border-subtle)] border-t-[var(--accent-primary)]" />
            <span>Loading more entries...</span>
          </div>
        )}
        {!loadingMore && hasMore && (
          <button
            type="button"
            onClick={onLoadMore}
            className="min-h-10 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-4 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-muted)] cursor-pointer"
          >
            Load more ({items.length} of {totalMatching})
          </button>
        )}
        {!loadingMore && !hasMore && items.length > 0 && (
          <p className="text-[11px] text-[var(--text-secondary)]/70">
            Showing all {items.length} of {totalMatching}{" "}
            {totalMatching === 1 ? "entry" : "entries"}
          </p>
        )}
      </div>
    </>
  );
}
