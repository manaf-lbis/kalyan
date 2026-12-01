"use client";

import * as React from "react";
import Link from "next/link";
import { FileJson, Plus, Search, User, X } from "lucide-react";
import { LedgerFeed } from "@/components/LedgerFeed";
import { PinLockScreen } from "@/components/PinLockScreen";
import { ReturnToggleSheet } from "@/components/ReturnToggleSheet";
import { TransactionFormSheet } from "@/components/TransactionFormSheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DEFAULT_SETTINGS,
  SettingsSchema,
  type LedgerSettings,
  type TransactionInput,
} from "@/lib/validation";
import type { TransactionDTO, TransactionListResult } from "@/types/ledger";

const SETTINGS_STORAGE_KEY = "kalyana-kuri-settings-v1";
const PAGE_SIZE = 25;
const SEARCH_DEBOUNCE_MS = 350;

interface LedgerAppProps {
  initialAuthenticated: boolean;
}

export function LedgerApp({ initialAuthenticated }: LedgerAppProps) {
  const [authenticated, setAuthenticated] = React.useState(initialAuthenticated);
  const [settings, setSettings] = React.useState<LedgerSettings>(DEFAULT_SETTINGS);

  const [items, setItems] = React.useState<TransactionDTO[]>([]);
  const [totalMatching, setTotalMatching] = React.useState(0);
  const [loading, setLoading] = React.useState(false);
  const [loadingMore, setLoadingMore] = React.useState(false);
  const [errorBanner, setErrorBanner] = React.useState<string | null>(null);

  // Filters (searchQuery is immediate UI state; debouncedSearch triggers fetch)
  const [searchQuery, setSearchQuery] = React.useState("");
  const [debouncedSearch, setDebouncedSearch] = React.useState("");
  const [bookFilter, setBookFilter] = React.useState<"all" | "1" | "2">("all");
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

  const abortRef = React.useRef<AbortController | null>(null);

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

  // Debounce search input (350ms)
  React.useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery.trim());
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const fetchPage = React.useCallback(
    async (skip: number, append: boolean) => {
      if (!authenticated) return;

      if (!append) {
        abortRef.current?.abort();
        abortRef.current = new AbortController();
        setLoading(true);
      } else {
        setLoadingMore(true);
      }
      setErrorBanner(null);

      try {
        const params = new URLSearchParams();
        if (debouncedSearch) params.set("q", debouncedSearch);
        if (bookFilter !== "all") params.set("bookNumber", bookFilter);
        if (pageFilter.trim()) params.set("pageNumber", pageFilter.trim());
        params.set("returned", returnedFilter);
        params.set("limit", String(PAGE_SIZE));
        params.set("skip", String(skip));

        const res = await fetch(`/api/transactions?${params.toString()}`, {
          cache: "no-store",
          signal: append ? undefined : abortRef.current?.signal,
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

        setTotalMatching(data.totalMatching);
        setItems((prev) => {
          if (!append) return data.items;
          const seen = new Set(prev.map((p) => p.id));
          const fresh = data.items.filter((d) => !seen.has(d.id));
          return [...prev, ...fresh];
        });
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        setErrorBanner("Unable to reach server. Check your connection.");
      } finally {
        if (append) {
          setLoadingMore(false);
        } else {
          setLoading(false);
        }
      }
    },
    [authenticated, debouncedSearch, bookFilter, pageFilter, returnedFilter]
  );

  // Fetch first page whenever filters or auth change
  React.useEffect(() => {
    if (!authenticated) return;
    const timer = setTimeout(() => {
      void fetchPage(0, false);
    }, 0);
    return () => clearTimeout(timer);
  }, [authenticated, fetchPage]);

  const hasMore = items.length < totalMatching;

  const handleLoadMore = React.useCallback(() => {
    if (loading || loadingMore || !hasMore) return;
    void fetchPage(items.length, true);
  }, [fetchPage, hasMore, items.length, loading, loadingMore]);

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

  const handleOptimisticReturnToggle = async (
    tx: TransactionDTO,
    returned: boolean,
    returnedAmount: number,
    remarks: string
  ) => {
    const prevItems = items;

    setItems((curr) =>
      curr.map((item) =>
        item.id === tx.id
          ? { ...item, returned, returnedAmount, remarks }
          : item
      )
    );

    const res = await fetch(`/api/transactions/${tx.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ returned, returnedAmount, remarks }),
    });

    if (!res.ok) {
      setItems(prevItems);
      setErrorBanner("Could not update status. Reverted.");
      return;
    }

    void fetchPage(0, false);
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
    await fetchPage(0, false);
  };

  const handleDeleteTransaction = async (id: string) => {
    const res = await fetch(`/api/transactions/${id}`, { method: "DELETE" });
    if (!res.ok) {
      const data = (await res.json()) as { error?: string };
      throw new Error(data.error ?? "Failed to delete entry");
    }
    await fetchPage(0, false);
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
              Gift Box
            </h1>
            <p className="text-[11px] text-[var(--text-secondary)]">
              {totalMatching} {totalMatching === 1 ? "record" : "records"} total
            </p>
          </div>

          {/* Desktop Action Buttons */}
          <div className="hidden items-center gap-2 md:flex">
            <Link
              href="/bulk"
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3.5 text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--bg-muted)]"
            >
              <FileJson className="h-4 w-4" />
              Bulk Import
            </Link>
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
            <Link
              href="/profile"
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3.5 text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--bg-muted)]"
            >
              <User className="h-4 w-4" />
              Profile
            </Link>
          </div>

          {/* Mobile Quick Links */}
          <div className="flex items-center gap-1 md:hidden">
            <Link
              href="/bulk"
              aria-label="Bulk Import"
              className="flex min-h-11 min-w-11 items-center justify-center rounded-xl text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]"
            >
              <FileJson className="h-5 w-5" />
            </Link>
            <Link
              href="/profile"
              aria-label="Profile & Stats"
              className="flex min-h-11 min-w-11 items-center justify-center rounded-xl text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]"
            >
              <User className="h-5 w-5" />
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-4 px-4 pt-4">
        {/* Search & Filter Controls */}
        <section className="space-y-2">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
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
                  onClick={() => {
                    setSearchQuery("");
                    setDebouncedSearch("");
                  }}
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
          </div>

          {/* Book Filter Pills + Clear Filters */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {(
                [
                  { id: "all", label: "All Books" },
                  { id: "1", label: "Book 1" },
                  { id: "2", label: "Book 2" },
                ] as const
              ).map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setBookFilter(b.id)}
                  className={`min-h-9 rounded-xl border px-3 text-xs font-medium transition cursor-pointer ${
                    bookFilter === b.id
                      ? "border-[var(--accent-primary)] bg-[var(--accent-primary)]/10 text-[var(--text-primary)]"
                      : "border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {b.label}
                </button>
              ))}
            </div>

            {(searchQuery ||
              pageFilter ||
              bookFilter !== "all" ||
              returnedFilter !== "all") && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setDebouncedSearch("");
                  setPageFilter("");
                  setBookFilter("all");
                  setReturnedFilter("all");
                }}
                className="min-h-9 rounded-xl px-2.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                Reset filters
              </button>
            )}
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
          loadingMore={loadingMore}
          hasMore={hasMore}
          totalMatching={totalMatching}
          settings={settings}
          onTapStatus={(tx) => setStatusTarget(tx)}
          onTapEdit={(tx) => {
            setEditingTx(tx);
            setFormOpen(true);
          }}
          onLoadMore={handleLoadMore}
        />
      </main>

      {/* Mobile Bottom Sticky Action Bar */}
      <nav
        aria-label="Primary actions"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border-subtle)] bg-[var(--bg-card)]/95 px-4 py-2.5 backdrop-blur-md md:hidden"
      >
        <div className="mx-auto flex max-w-md items-center gap-2">
          <Link
            href="/bulk"
            className="flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] text-xs font-semibold text-[var(--text-primary)]"
          >
            <FileJson className="h-4 w-4" />
            Bulk
          </Link>
          <Button
            type="button"
            onClick={() => {
              setEditingTx(null);
              setFormOpen(true);
            }}
            className="flex-[1.3]"
          >
            <Plus className="h-4 w-4" />
            Add Entry
          </Button>
          <Link
            href="/profile"
            className="flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] text-xs font-semibold text-[var(--text-primary)]"
          >
            <User className="h-4 w-4" />
            Profile
          </Link>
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
        defaultBookNumber={bookFilter === "2" ? 2 : 1}
        defaultPageNumber={Number(pageFilter) || 1}
        onClose={() => {
          setFormOpen(false);
          setEditingTx(null);
        }}
        onSubmit={handleSaveTransaction}
        onDelete={handleDeleteTransaction}
      />
    </div>
  );
}
