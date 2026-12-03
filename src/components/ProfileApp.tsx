"use client";

import * as React from "react";
import Link from "next/link";
import { BookOpen, ChevronLeft, ChevronRight, FileJson, Server, User } from "lucide-react";
import { DuplicatesPanel } from "@/components/DuplicatesPanel";
import { KpiSummaryStrip } from "@/components/KpiSummaryStrip";
import { PinLockScreen } from "@/components/PinLockScreen";
import { SettingsPanel } from "@/components/SettingsPanel";
import {
  applyThemeToDocument,
  loadLocalSettings,
  saveLocalSettings,
} from "@/lib/theme";
import { DEFAULT_SETTINGS, type LedgerSettings } from "@/lib/validation";
import type { LedgerKpiSummary, TransactionListResult } from "@/types/ledger";

const EMPTY_KPI: LedgerKpiSummary = {
  totalReceivedAmount: 0,
  totalCount: 0,
  returnedAmount: 0,
  returnedCount: 0,
  pendingAmount: 0,
  pendingCount: 0,
};

interface ProfileAppProps {
  initialAuthenticated: boolean;
}

export function ProfileApp({ initialAuthenticated }: ProfileAppProps) {
  const [authenticated, setAuthenticated] = React.useState(initialAuthenticated);
  const [settings, setSettings] = React.useState<LedgerSettings>(DEFAULT_SETTINGS);
  const [kpi, setKpi] = React.useState<LedgerKpiSummary>(EMPTY_KPI);
  const [loadingKpi, setLoadingKpi] = React.useState(true);

  React.useEffect(() => {
    const timer = setTimeout(() => {
      setSettings(loadLocalSettings());
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  React.useEffect(() => {
    applyThemeToDocument(settings.theme);
    if (settings.theme !== "system") return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const handler = () => applyThemeToDocument("system");
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, [settings.theme]);

  const fetchKpi = React.useCallback(async () => {
    if (!authenticated) return;
    setLoadingKpi(true);
    try {
      const res = await fetch("/api/transactions?returned=all&limit=1", {
        cache: "no-store",
      });
      if (res.status === 401) {
        setAuthenticated(false);
        return;
      }
      if (!res.ok) return;
      const data = (await res.json()) as TransactionListResult;
      if (data.kpi) {
        setKpi(data.kpi);
      }
    } catch {
      // Ignore transient network errors
    } finally {
      setLoadingKpi(false);
    }
  }, [authenticated]);

  React.useEffect(() => {
    if (!authenticated) return;
    const timer = setTimeout(() => {
      void fetchKpi();
    }, 0);
    return () => clearTimeout(timer);
  }, [authenticated, fetchKpi]);

  const handleSettingsChange = React.useCallback((next: LedgerSettings) => {
    setSettings(next);
    saveLocalSettings(next);
  }, []);

  const handleLockWorkspace = async () => {
    await fetch("/api/auth/pin", { method: "DELETE" });
    setAuthenticated(false);
  };

  if (!authenticated) {
    return <PinLockScreen onUnlocked={() => setAuthenticated(true)} />;
  }

  return (
    <div className="min-h-dvh bg-[var(--bg-page)] pb-24 md:pb-10">
      <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-page)]/92 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-4xl items-center justify-between gap-3 px-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <Link
              href="/"
              aria-label="Back to Ledger"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--bg-muted)]/80 text-[var(--text-primary)] transition hover:bg-[var(--bg-muted)] active:scale-95"
            >
              <ChevronLeft className="h-5 w-5" />
            </Link>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-bold tracking-tight text-[var(--text-primary)] sm:text-base">
                Profile & Stats
              </h1>
              <p className="truncate text-[11px] text-[var(--text-secondary)]">
                Summary, MCP & preferences
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <Link
              href="/bulk"
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--accent-primary)] px-3 text-xs font-semibold text-[var(--accent-primary-fg)] hover:opacity-90"
            >
              <FileJson className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Bulk Import</span>
            </Link>
            <Link
              href="/"
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-muted)]"
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Ledger</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-5 px-4 pt-4">
        {loadingKpi ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="col-span-2 h-32 animate-pulse rounded-2xl border border-[var(--border-subtle)]/70 bg-[var(--bg-card)]/60 sm:col-span-1" />
            <div className="h-32 animate-pulse rounded-2xl border border-[var(--border-subtle)]/70 bg-[var(--bg-card)]/60" />
            <div className="h-32 animate-pulse rounded-2xl border border-[var(--border-subtle)]/70 bg-[var(--bg-card)]/60" />
          </div>
        ) : (
          <KpiSummaryStrip kpi={kpi} settings={settings} />
        )}

        {/* MCP Server & LLM Access Link Card */}
        <Link
          href="/mcp"
          className="flex items-center justify-between gap-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 transition hover:border-[var(--accent-primary)]/50 hover:shadow-sm active:scale-[0.99] sm:p-5"
        >
          <div className="flex items-center gap-3.5">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-primary)]/12 text-[var(--accent-primary)]">
              <Server className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                MCP Server & LLM Access
              </h2>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                Server URL, OAuth Client ID/Secret, regenerate, revoke & logs
              </p>
            </div>
          </div>
          <ChevronRight className="h-5 w-5 shrink-0 text-[var(--text-secondary)]" />
        </Link>

        {/* Find & Remove Duplicates (Auto-marks 1 of 2 for quick delete) */}
        <DuplicatesPanel
          settings={settings}
          onCleaned={() => void fetchKpi()}
        />

        <SettingsPanel
          settings={settings}
          onChange={handleSettingsChange}
          onLockWorkspace={handleLockWorkspace}
        />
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
          <Link
            href="/bulk"
            className="flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] text-xs font-semibold text-[var(--text-primary)]"
          >
            <FileJson className="h-4 w-4" />
            Bulk
          </Link>
          <span className="flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[var(--accent-primary)] text-xs font-semibold text-[var(--accent-primary-fg)]">
            <User className="h-4 w-4" />
            Profile
          </span>
        </div>
      </nav>
    </div>
  );
}
