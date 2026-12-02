"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowLeft, BookOpen, ChevronRight, FileJson, Server, User } from "lucide-react";
import { KpiSummaryStrip } from "@/components/KpiSummaryStrip";
import { PinLockScreen } from "@/components/PinLockScreen";
import { SettingsPanel } from "@/components/SettingsPanel";
import {
  DEFAULT_SETTINGS,
  SettingsSchema,
  type LedgerSettings,
} from "@/lib/validation";
import type { LedgerKpiSummary, TransactionListResult } from "@/types/ledger";

const SETTINGS_STORAGE_KEY = "kalyana-kuri-settings-v1";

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

  React.useEffect(() => {
    const timer = setTimeout(() => {
      try {
        const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
        if (raw) {
          const parsed = SettingsSchema.safeParse(JSON.parse(raw));
          if (parsed.success) {
            setSettings(parsed.data);
          }
        }
      } catch {
        // Ignore corrupt localStorage
      }
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  React.useEffect(() => {
    document.documentElement.setAttribute("data-theme", settings.theme);
  }, [settings.theme]);

  const fetchKpi = React.useCallback(async () => {
    if (!authenticated) return;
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
    }
  }, [authenticated]);

  React.useEffect(() => {
    if (!authenticated) return;
    const timer = setTimeout(() => {
      void fetchKpi();
    }, 0);
    return () => clearTimeout(timer);
  }, [authenticated, fetchKpi]);

  React.useEffect(() => {
    if (!authenticated) return;
    void fetch("/api/settings", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { settings?: LedgerSettings } | null) => {
        if (data?.settings) {
          const parsed = SettingsSchema.safeParse(data.settings);
          if (parsed.success) {
            setSettings(parsed.data);
            try {
              localStorage.setItem(
                SETTINGS_STORAGE_KEY,
                JSON.stringify(parsed.data)
              );
            } catch {
              // Ignore
            }
          }
        }
      })
      .catch(() => {});
  }, [authenticated]);

  const handleSettingsChange = React.useCallback((next: LedgerSettings) => {
    setSettings(next);
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore
    }
    void fetch("/api/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(next),
    }).catch(() => {});
  }, []);

  const handleLockWorkspace = async () => {
    await fetch("/api/auth/pin", { method: "DELETE" });
    setAuthenticated(false);
  };

  const handleDeduplicate = async (): Promise<number> => {
    const res = await fetch("/api/transactions/dedupe", { method: "POST" });
    if (!res.ok) throw new Error("Dedupe failed");
    const data = (await res.json()) as { removedCount: number };
    await fetchKpi();
    return data.removedCount;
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
              href="/"
              aria-label="Back to Ledger"
              className="flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)] hover:bg-[var(--bg-muted)]"
            >
              <ArrowLeft className="h-5 w-5" />
            </Link>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-[var(--text-primary)]">
                Profile & Stats
              </h1>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Ledger summary, appearance & database backup
              </p>
            </div>
          </div>

          <div className="hidden items-center gap-2 md:flex">
            <Link
              href="/bulk"
              className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[var(--accent-primary)] px-3.5 text-xs font-semibold text-[var(--accent-primary-fg)] hover:opacity-90"
            >
              <FileJson className="h-4 w-4" />
              Bulk Import
            </Link>
            <Link
              href="/"
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-muted)]"
            >
              <BookOpen className="h-4 w-4" />
              Ledger
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-5 px-4 pt-4">
        <KpiSummaryStrip kpi={kpi} settings={settings} />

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

        <SettingsPanel
          settings={settings}
          onChange={handleSettingsChange}
          onLockWorkspace={handleLockWorkspace}
          onDeduplicate={handleDeduplicate}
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
