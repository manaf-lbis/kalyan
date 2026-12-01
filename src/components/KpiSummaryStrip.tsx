"use client";

import * as React from "react";
import { formatCurrency } from "@/lib/format";
import type { LedgerSettings } from "@/lib/validation";
import type { LedgerKpiSummary } from "@/types/ledger";

interface KpiSummaryStripProps {
  kpi: LedgerKpiSummary;
  settings: LedgerSettings;
}

export function KpiSummaryStrip({ kpi, settings }: KpiSummaryStripProps) {
  return (
    <section
      aria-label="Ledger Summary"
      className="grid grid-cols-3 gap-2 sm:gap-3"
    >
      {/* Total Received */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3 sm:p-4">
        <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-secondary)]">
          Received
        </p>
        <p className="mt-1 truncate text-base font-bold tabular-nums text-[var(--text-primary)] sm:text-xl">
          {formatCurrency(kpi.totalReceivedAmount, settings.currencyFormat)}
        </p>
        <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
          {kpi.totalCount} {kpi.totalCount === 1 ? "entry" : "entries"}
        </p>
      </div>

      {/* Returned */}
      <div
        className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3 sm:p-4"
        style={{ borderLeftWidth: 3, borderLeftColor: settings.returnedYesColor }}
      >
        <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-secondary)]">
          Returned
        </p>
        <p
          className="mt-1 truncate text-base font-bold tabular-nums sm:text-xl"
          style={{ color: settings.returnedYesColor }}
        >
          {formatCurrency(kpi.returnedAmount, settings.currencyFormat)}
        </p>
        <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
          {kpi.returnedCount} settled
        </p>
      </div>

      {/* Pending Return */}
      <div
        className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3 sm:p-4"
        style={{ borderLeftWidth: 3, borderLeftColor: settings.returnedNoColor }}
      >
        <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-secondary)]">
          Pending
        </p>
        <p
          className="mt-1 truncate text-base font-bold tabular-nums sm:text-xl"
          style={{ color: settings.returnedNoColor }}
        >
          {formatCurrency(kpi.pendingAmount, settings.currencyFormat)}
        </p>
        <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
          {kpi.pendingCount} pending
        </p>
      </div>
    </section>
  );
}
