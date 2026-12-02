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
  const settledPct =
    kpi.totalCount > 0
      ? Math.round((kpi.returnedCount / kpi.totalCount) * 100)
      : 0;
  const pendingPct = kpi.totalCount > 0 ? 100 - settledPct : 0;

  return (
    <section aria-label="Ledger Summary" className="space-y-3">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {/* Hero Card: Total Received */}
        <div className="col-span-2 relative overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 sm:col-span-1 sm:p-5">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-8 -top-8 h-28 w-28 rounded-full opacity-15 blur-2xl"
            style={{ backgroundColor: "var(--accent-primary)" }}
          />

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--accent-primary)]/12 text-[var(--accent-primary)]">
                <ArrowDownLeft className="h-4 w-4" />
              </span>
              <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                Total Received
              </span>
            </div>
            <span className="rounded-full bg-[var(--bg-muted)] px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-[var(--text-primary)]">
              {kpi.totalCount} {kpi.totalCount === 1 ? "entry" : "entries"}
            </span>
          </div>

          <p className="mt-2.5 text-2xl font-bold tracking-tight tabular-nums text-[var(--text-primary)] sm:text-3xl">
            {formatCurrency(kpi.totalReceivedAmount, settings.currencyFormat)}
          </p>

          <div className="mt-4 space-y-1.5">
            <div className="flex h-2 w-full overflow-hidden rounded-full bg-[var(--bg-muted)]">
              <div
                className="h-full transition-all duration-300"
                style={{
                  width: `${settledPct}%`,
                  backgroundColor: settings.returnedYesColor,
                }}
              />
              <div
                className="h-full transition-all duration-300"
                style={{
                  width: `${pendingPct}%`,
                  backgroundColor: hexToRgba(settings.returnedNoColor, 0.45),
                }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
              <span>{settledPct}% settled</span>
              <span>{pendingPct}% pending</span>
            </div>
          </div>
        </div>

        {/* Returned Card */}
        <div className="flex flex-col justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span
              className="flex h-8 w-8 items-center justify-center rounded-xl"
              style={{
                backgroundColor: hexToRgba(settings.returnedYesColor, 0.14),
                color: settings.returnedYesColor,
              }}
            >
              <CheckCircle2 className="h-4 w-4" />
            </span>
            <span
              className="rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums"
              style={{
                backgroundColor: hexToRgba(settings.returnedYesColor, 0.12),
                color: settings.returnedYesColor,
              }}
            >
              {settledPct}%
            </span>
          </div>

          <div className="mt-3">
            <p className="text-xs font-medium text-[var(--text-secondary)]">
              Returned
            </p>
            <p
              className="mt-1 text-lg font-bold tracking-tight tabular-nums sm:text-2xl"
              style={{ color: settings.returnedYesColor }}
            >
              {formatCurrency(kpi.returnedAmount, settings.currencyFormat)}
            </p>
          </div>

          <p className="mt-2 text-xs text-[var(--text-secondary)]">
            <span className="font-semibold tabular-nums text-[var(--text-primary)]">
              {kpi.returnedCount}
            </span>{" "}
            of {kpi.totalCount} settled
          </p>
        </div>

        {/* Pending Card */}
        <div className="flex flex-col justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span
              className="flex h-8 w-8 items-center justify-center rounded-xl"
              style={{
                backgroundColor: hexToRgba(settings.returnedNoColor, 0.14),
                color: settings.returnedNoColor,
              }}
            >
              <Clock className="h-4 w-4" />
            </span>
            <span
              className="rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums"
              style={{
                backgroundColor: hexToRgba(settings.returnedNoColor, 0.12),
                color: settings.returnedNoColor,
              }}
            >
              {pendingPct}%
            </span>
          </div>

          <div className="mt-3">
            <p className="text-xs font-medium text-[var(--text-secondary)]">
              Pending Return
            </p>
            <p
              className="mt-1 text-lg font-bold tracking-tight tabular-nums sm:text-2xl"
              style={{ color: settings.returnedNoColor }}
            >
              {formatCurrency(kpi.pendingAmount, settings.currencyFormat)}
            </p>
          </div>

          <p className="mt-2 text-xs text-[var(--text-secondary)]">
            <span className="font-semibold tabular-nums text-[var(--text-primary)]">
              {kpi.pendingCount}
            </span>{" "}
            of {kpi.totalCount} pending
          </p>
        </div>
      </div>
    </section>
  );
}
