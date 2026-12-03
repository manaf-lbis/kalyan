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

  if (loading) {
    return (
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {Array.from({ length: 6 }).map((_, i) => (
          <div
            key={i}
            className="space-y-3 rounded-2xl border border-[var(--border-subtle)]/70 bg-[color-mix(in_srgb,var(--bg-card)_70%,transparent)] p-3.5 backdrop-blur-md"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="h-9 w-9 animate-pulse rounded-xl bg-[var(--bg-muted)]" />
                <div className="space-y-1.5">
                  <div className="h-3.5 w-28 animate-pulse rounded-md bg-[var(--bg-muted)]" />
                  <div className="h-2.5 w-20 animate-pulse rounded-md bg-[var(--bg-muted)]" />
                </div>
              </div>
              <div className="h-5 w-16 animate-pulse rounded-md bg-[var(--bg-muted)]" />
            </div>
            <div className="flex items-center justify-between border-t border-[var(--border-subtle)]/40 pt-2.5">
              <div className="h-2.5 w-24 animate-pulse rounded-md bg-[var(--bg-muted)]" />
              <div className="h-6 w-20 animate-pulse rounded-full bg-[var(--bg-muted)]" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-card)]/70 px-6 py-14 text-center backdrop-blur-md">
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--bg-muted)] text-[var(--text-secondary)]">
          <BookOpen className="h-6 w-6" />
        </span>
        <p className="mt-3.5 text-sm font-semibold text-[var(--text-primary)]">
          No kuri entries found
        </p>
        <p className="mt-1 max-w-xs text-xs text-[var(--text-secondary)]">
          Try clearing your filters, tap Add Entry below, or open Bulk Import to
          import notebook pages.
        </p>
      </div>
    );
  }

  return (
    <>
      {/* Unified Responsive Glassmorphism Card Grid (Mobile + Desktop) */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {items.map((tx) => {
          const badgeColor = tx.returned
            ? settings.returnedYesColor
            : settings.returnedNoColor;

          return (
            <div
              key={tx.id}
              role="button"
              tabIndex={0}
              onTouchStart={(e) => handleMobileTouchStart(tx, e)}
              onTouchMove={handleMobileTouchMove}
              onTouchEnd={cancelLongPress}
              onTouchCancel={cancelLongPress}
              onContextMenu={(e) => e.preventDefault()}
              onClick={() => {
                if (
                  typeof window !== "undefined" &&
                  window.matchMedia("(min-width: 768px)").matches
                ) {
                  onTapEdit(tx);
                }
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onTapEdit(tx);
                }
              }}
              className={`group relative select-none overflow-hidden rounded-2xl border border-[var(--border-subtle)]/80 bg-[color-mix(in_srgb,var(--bg-card)_78%,transparent)] shadow-[0_6px_24px_-10px_rgba(0,0,0,0.12)] backdrop-blur-md transition-all active:scale-[0.99] md:cursor-pointer md:hover:-translate-y-0.5 md:hover:border-[var(--text-secondary)]/35 md:hover:shadow-[0_12px_28px_-12px_rgba(0,0,0,0.18)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]/40 ${
                isCompact ? "p-3" : "p-3.5 sm:p-4"
              }`}
            >
              {/* Subtle glass highlight sheen */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/35 to-transparent"
              />

              {/* Top Row: Avatar + Name + Book/Page + Amount */}
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                  <span
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[11px] font-bold tracking-wide backdrop-blur-xs"
                    style={{
                      backgroundColor: hexToRgba(badgeColor, 0.14),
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
                      {tx.matchLabel && tx.matchScore !== undefined && (
                        <span className="shrink-0 rounded-full bg-[var(--accent-primary)]/10 px-1.5 py-0.5 text-[9px] font-medium tracking-tight text-[var(--accent-primary)]">
                          {tx.matchScore}% · {tx.matchLabel}
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                      <span className="rounded-md bg-[var(--bg-muted)]/80 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--text-secondary)]">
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
                  isCompact
                    ? "mt-2.5"
                    : "mt-3 border-t border-[var(--border-subtle)]/50 pt-2.5"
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
                      <span className="md:hidden">Hold card to edit</span>
                      <span className="hidden md:inline">Click card to edit</span>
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
                  className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold backdrop-blur-xs transition active:scale-95 cursor-pointer"
                  style={{
                    backgroundColor: hexToRgba(badgeColor, 0.16),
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
            className="min-h-10 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)]/80 px-4 text-xs font-medium text-[var(--text-primary)] backdrop-blur-md hover:bg-[var(--bg-muted)] cursor-pointer"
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
