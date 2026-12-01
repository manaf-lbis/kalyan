"use client";

import * as React from "react";
import {
  FileJson,
  Plus,
  Search,
  Settings2,
  SlidersHorizontal,
  Undo2,
  X,
} from "lucide-react";
import { BulkPasteSheet } from "@/components/BulkPasteSheet";
import { KpiSummaryStrip } from "@/components/KpiSummaryStrip";
import { LedgerFeed } from "@/components/LedgerFeed";
import { PinLockScreen } from "@/components/PinLockScreen";
import { ReturnToggleSheet } from "@/components/ReturnToggleSheet";
import { SettingsSheet } from "@/components/SettingsSheet";
import { TransactionFormSheet } from "@/components/TransactionFormSheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatCurrency } from "@/lib/format";
import {
  DEFAULT_SETTINGS,
  SettingsSchema,
  type LedgerSettings,
  type TransactionInput,
} from "@/lib/validation";
import type {
  BulkInsertResult,
  LedgerKpiSummary,
  TransactionDTO,
  TransactionListResult,
} from "@/types/ledger";

const SETTINGS_STORAGE_KEY = "kalyana-kuri-settings-v1";

interface LedgerAppProps {
  initialAuthenticated: boolean;
}

const EMPTY_KPI: LedgerKpiSummary = {
  totalReceivedAmount: 0,
  totalCount: 0,
  returnedAmount: 0,
  returnedCount: 0,
  pendingAmount: 0,
  pendingCount: 0,
};

export function LedgerApp({ initialAuthenticated }: LedgerAppProps) {
  const [authenticated, setAuthenticated] = React.useState(initialAuthenticated);
  const [settings, setSettings] = React.useState<LedgerSettings>(DEFAULT_SETTINGS);

  const [items, setItems] = React.useState<TransactionDTO[]>([]);
  const [kpi, setKpi] = React.useState<LedgerKpiSummary>(EMPTY_KPI);
  const [totalMatching, setTotalMatching] = React.useState(0);
  const [loading, setLoading] = React.useState(false);
  const [errorBanner, setErrorBanner] = React.useState<string | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = React.useState("");
  const [pageFilter, setPageFilter] = React.useState("");
  const [returnedFilter, setReturnedFilter] = React.useState<
    "all" | "false" | "true"
  >("all");

  // Sheets / Modals
  const [statusTarget, setStatusTarget] = React.useState<TransactionDTO | null>(
    null
  );
  const [formOpen, setFormOpen] = React.useState(false);
  const [editingTx, setEditingTx] = React.useState<TransactionDTO | null>(null);
  const [bulkOpen, setBulkOpen] = React.useState(false);
  const [settingsOpen, setSettingsOpen] = React.useState(false);

  // 30-second Batch Undo Toast
  const [undoBanner, setUndoBanner] = React.useState<{
    batchId: string;
    insertedCount: number;
    totalAmount: number;
    secondsLeft: number;
  } | null>(null);

  // Load settings from localStorage asynchronously on mount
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

  const handleSettingsChange = React.useCallback((next: LedgerSettings) => {
    setSettings(next);
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
    void fetch("/api/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(next),
    }).catch(() => {});
  }, []);

  const fetchTransactions = React.useCallback(async () => {
    if (!authenticated) return;
    setLoading(true);
    setErrorBanner(null);

    try {
      const params = new URLSearchParams();
      if (searchQuery.trim()) params.set("q", searchQuery.trim());
      if (pageFilter.trim()) params.set("pageNumber", pageFilter.trim());
      params.set("returned", returnedFilter);
      params.set("limit", "100");

      const res = await fetch(`/api/transactions?${params.toString()}`, {
        cache: "no-store",
      });

      if (res.status === 401) {
        setAuthenticated(false);
        return;
      }

      const data = (await res.json()) as TransactionListResult & {
        error?: string;
      };
      if (!res.ok) {
        setErrorBanner(data.error ?? "Failed to load ledger");
        return;
      }

      setItems(data.items);
      setTotalMatching(data.totalMatching);
      setKpi(data.kpi);
    } catch {
      setErrorBanner("Unable to reach server. Check your connection.");
    } finally {
      setLoading(false);
    }
  }, [authenticated, searchQuery, pageFilter, returnedFilter]);

  // Debounced fetch when filters or auth change
  React.useEffect(() => {
    if (!authenticated) return;
    const timer = setTimeout(() => {
      void fetchTransactions();
    }, 200);
    return () => clearTimeout(timer);
  }, [authenticated, fetchTransactions]);

  // Sync server settings once unlocked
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

  // 30-second countdown for Batch Undo banner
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

  const handleOptimisticReturnToggle = async (
    tx: TransactionDTO,
    returned: boolean,
    remarks: string
  ) => {
    const prevItems = items;
    const prevKpi = kpi;

    // Optimistic update
    setItems((curr) =>
      curr.map((item) =>
        item.id === tx.id ? { ...item, returned, remarks } : item
      )
    );

    if (tx.returned !== returned) {
      const delta = tx.amount;
      setKpi((curr) => ({
        ...curr,
        returnedAmount: returned
          ? curr.returnedAmount + delta
          : curr.returnedAmount - delta,
        returnedCount: returned
          ? curr.returnedCount + 1
          : curr.returnedCount - 1,
        pendingAmount: returned
          ? curr.pendingAmount - delta
          : curr.pendingAmount + delta,
        pendingCount: returned
          ? curr.pendingCount - 1
          : curr.pendingCount + 1,
      }));
    }

    const res = await fetch(`/api/transactions/${tx.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ returned, remarks }),
    });

    if (!res.ok) {
      setItems(prevItems);
      setKpi(prevKpi);
      setErrorBanner("Could not update status. Reverted.");
      return;
    }

    void fetchTransactions();
  };

  const handleSaveTransaction = async (
    input: TransactionInput,
    editingId?: string
  ) => {
    const url = editingId
      ? `/api/transactions/${editingId}`
      : "/api/transactions";
    const method = editingId ? "PATCH" : "POST";

    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });

    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      throw new Error(data.error ?? "Failed to save transaction");
    }
    await fetchTransactions();
  };

  const handleDeleteTransaction = async (id: string) => {
    const res = await fetch(`/api/transactions/${id}`, { method: "DELETE" });
    if (!res.ok) {
      const data = (await res.json()) as { error?: string };
      throw new Error(data.error ?? "Failed to delete entry");
    }
    await fetchTransactions();
  };

  const handleBulkCommitted = (result: BulkInsertResult) => {
    setUndoBanner({
      batchId: result.batchId,
      insertedCount: result.insertedCount,
      totalAmount: result.totalAmount,
      secondsLeft: 30,
    });
    void fetchTransactions();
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
      setErrorBanner("Failed to undo batch.");
    }
    await fetchTransactions();
  };

  const handleLockWorkspace = async () => {
    await fetch("/api/auth/pin", { method: "DELETE" });
    setSettingsOpen(false);
    setAuthenticated(false);
  };

  if (!authenticated) {
    return <PinLockScreen onUnlocked={() => setAuthenticated(true)} />;
  }

  return (
    <div className="min-h-dvh bg-[var(--bg-page)] pb-24 md:pb-10">
      {/* Top Header */}
      <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-page)]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
          <div className="min-w-0">
            <h1 className="truncate text-lg font-bold tracking-tight text-[var(--text-primary)]">
              Kalyana Kuri Ledger
            </h1>
            <p className="text-[11px] text-[var(--text-secondary)]">
              {totalMatching} {totalMatching === 1 ? "record" : "records"} shown
            </p>
          </div>

          {/* Desktop Action Buttons */}
          <div className="hidden items-center gap-2 md:flex">
            <Button
              type="button"
              variant="outline"
              onClick={() => setBulkOpen(true)}
            >
              <FileJson className="h-4 w-4" />
              Bulk JSON Paste
            </Button>
            <Button
              type="button"
              onClick={() => {
                setEditingTx(null);
                setFormOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              Add Entry
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Settings"
              onClick={() => setSettingsOpen(true)}
            >
              <Settings2 className="h-5 w-5" />
            </Button>
          </div>

          {/* Mobile Settings Icon */}
          <div className="flex items-center md:hidden">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Customize & Settings"
              onClick={() => setSettingsOpen(true)}
            >
              <SlidersHorizontal className="h-5 w-5" />
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-4 px-4 pt-4">
        {/* Top Summary Strip */}
        <KpiSummaryStrip kpi={kpi} settings={settings} />

        {/* Search & Filter Controls */}
        <section className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name, veettuperu, remarks (fuzzy)..."
              className="pl-10 pr-9"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Input
              type="number"
              inputMode="numeric"
              min={1}
              value={pageFilter}
              onChange={(e) => setPageFilter(e.target.value)}
              placeholder="Pg #"
              className="w-20"
            />

            <div className="flex flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-1 sm:flex-initial">
              {(
                [
                  { id: "all", label: "All" },
                  { id: "false", label: "Pending" },
                  { id: "true", label: "Returned" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setReturnedFilter(tab.id)}
                  className={`min-h-9 flex-1 rounded-lg px-3 text-xs font-medium transition cursor-pointer sm:flex-initial ${
                    returnedFilter === tab.id
                      ? "bg-[var(--accent-primary)] text-[var(--accent-primary-fg)]"
                      : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </section>

        {errorBanner && (
          <div className="flex items-center justify-between rounded-xl bg-red-500/10 px-3.5 py-2.5 text-xs font-medium text-red-600 dark:text-red-400">
            <span>{errorBanner}</span>
            <button
              type="button"
              onClick={() => setErrorBanner(null)}
              className="ml-2 underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Color-Coded Ledger Feed */}
        <LedgerFeed
          items={items}
          loading={loading}
          settings={settings}
          onTapStatus={(tx) => setStatusTarget(tx)}
          onTapEdit={(tx) => {
            setEditingTx(tx);
            setFormOpen(true);
          }}
        />
      </main>

      {/* 30-Second Batch Undo Toast */}
      {undoBanner && (
        <div className="fixed bottom-20 left-4 right-4 z-40 mx-auto flex max-w-md items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--text-primary)] px-4 py-3 text-xs text-[var(--bg-page)] shadow-xl md:bottom-6">
          <div className="min-w-0">
            <p className="font-semibold">
              Imported {undoBanner.insertedCount} entries (
              {formatCurrency(undoBanner.totalAmount, settings.currencyFormat)})
            </p>
            <p className="opacity-80">
              Undo available for {undoBanner.secondsLeft}s
            </p>
          </div>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() => void handleUndoBatch()}
          >
            <Undo2 className="h-3.5 w-3.5" />
            Undo
          </Button>
        </div>
      )}

      {/* Mobile Bottom Sticky Action Bar */}
      <nav
        aria-label="Primary actions"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border-subtle)] bg-[var(--bg-card)]/95 px-4 py-2.5 backdrop-blur-md md:hidden"
      >
        <div className="mx-auto flex max-w-md items-center gap-2.5">
          <Button
            type="button"
            variant="outline"
            onClick={() => setBulkOpen(true)}
            className="flex-1"
          >
            <FileJson className="h-4 w-4" />
            Bulk Paste
          </Button>
          <Button
            type="button"
            onClick={() => {
              setEditingTx(null);
              setFormOpen(true);
            }}
            className="flex-1"
          >
            <Plus className="h-4 w-4" />
            Add Entry
          </Button>
        </div>
      </nav>

      {/* Drawers / Bottom Sheets */}
      <ReturnToggleSheet
        key={statusTarget?.id ?? "none"}
        transaction={statusTarget}
        settings={settings}
        onClose={() => setStatusTarget(null)}
        onConfirm={handleOptimisticReturnToggle}
      />

      <TransactionFormSheet
        key={editingTx?.id ?? (formOpen ? "new-open" : "new-closed")}
        open={formOpen}
        editing={editingTx}
        defaultPageNumber={Number(pageFilter) || 1}
        onClose={() => {
          setFormOpen(false);
          setEditingTx(null);
        }}
        onSubmit={handleSaveTransaction}
        onDelete={handleDeleteTransaction}
      />

      <BulkPasteSheet
        open={bulkOpen}
        settings={settings}
        onClose={() => setBulkOpen(false)}
        onCommitted={handleBulkCommitted}
      />

      <SettingsSheet
        open={settingsOpen}
        settings={settings}
        onClose={() => setSettingsOpen(false)}
        onChange={handleSettingsChange}
        onLockWorkspace={handleLockWorkspace}
      />
    </div>
  );
}
