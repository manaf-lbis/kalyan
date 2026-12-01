"use client";

import * as React from "react";
import { ArrowDownLeft, CheckCircle2, Clock } from "lucide-react";
import { formatCurrency, hexToRgba } from "@/lib/format";
import type { LedgerSettings } from "@/lib/validation";
import type { LedgerKpiSummary } from "@/types/ledger";

interface KpiSummaryStripProps {
  kpi: LedgerKpiSummary;
  settings: LedgerSettings;
}

export function KpiSummaryStrip({ kpi, settings }: KpiSummaryStripProps) {
  const returnedPct =
    kpi.totalCount > 0
      ? Math.round((kpi.returnedCount / kpi.totalCount) * 100)
      : 0;

  return (
    <section
      aria-label="Ledger Summary"
      className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3"
    >
      {/* Total Received (Full-width hero on mobile, 1st col on desktop) */}
      <div className="col-span-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 shadow-xs sm:col-span-1">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--accent-primary)]/12 text-[var(--accent-primary)]">
              <ArrowDownLeft className="h-4 w-4" />
            </span>
            <span className="text-xs font-medium text-[var(--text-secondary)]">
              Total Received
            </span>
          </div>
          <span className="rounded-full bg-[var(--bg-muted)] px-2 py-0.5 text-[11px] font-medium tabular-nums text-[var(--text-secondary)]">
            {kpi.totalCount} {kpi.totalCount === 1 ? "entry" : "entries"}
          </span>
        </div>

        <p className="mt-3 text-2xl font-bold tracking-tight tabular-nums text-[var(--text-primary)]">
          {formatCurrency(kpi.totalReceivedAmount, settings.currencyFormat)}
        </p>

        {/* Settlement progress bar */}
        <div className="mt-3 space-y-1">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-muted)]">
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${returnedPct}%`,
                backgroundColor: settings.returnedYesColor,
              }}
            />
          </div>
          <p className="text-[11px] text-[var(--text-secondary)]">
            {returnedPct}% settled by count
          </p>
        </div>
      </div>

      {/* Returned */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 shadow-xs">
        <div className="flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-2">
            <span
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl"
              style={{
                backgroundColor: hexToRgba(settings.returnedYesColor, 0.14),
                color: settings.returnedYesColor,
              }}
            >
              <CheckCircle2 className="h-4 w-4" />
            </span>
            <span className="text-xs font-medium text-[var(--text-secondary)]">
              Returned
            </span>
          </div>
        </div>

        <p
          className="mt-3 text-xl font-bold tracking-tight tabular-nums sm:text-2xl"
          style={{ color: settings.returnedYesColor }}
        >
          {formatCurrency(kpi.returnedAmount, settings.currencyFormat)}
        </p>

        <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
          <span className="font-semibold tabular-nums text-[var(--text-primary)]">
            {kpi.returnedCount}
          </span>{" "}
          settled
        </p>
      </div>

      {/* Pending Return */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 shadow-xs">
        <div className="flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-2">
            <span
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl"
              style={{
                backgroundColor: hexToRgba(settings.returnedNoColor, 0.14),
                color: settings.returnedNoColor,
              }}
            >
              <Clock className="h-4 w-4" />
            </span>
            <span className="text-xs font-medium text-[var(--text-secondary)]">
              Pending
            </span>
          </div>
        </div>

        <p
          className="mt-3 text-xl font-bold tracking-tight tabular-nums sm:text-2xl"
          style={{ color: settings.returnedNoColor }}
        >
          {formatCurrency(kpi.pendingAmount, settings.currencyFormat)}
        </p>

        <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
          <span className="font-semibold tabular-nums text-[var(--text-primary)]">
            {kpi.pendingCount}
          </span>{" "}
          to return
        </p>
      </div>
    </section>
  );
}
