"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowUpDown, FileJson, Loader2, Plus, Search, User, X } from "lucide-react";
import { LedgerFeed } from "@/components/LedgerFeed";
import { PinLockScreen } from "@/components/PinLockScreen";
import { ReturnToggleSheet } from "@/components/ReturnToggleSheet";
import { TransactionFormSheet } from "@/components/TransactionFormSheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { applyThemeToDocument, loadLocalSettings } from "@/lib/theme";
import {
  DEFAULT_SETTINGS,
  type LedgerSettings,
  type SortOption,
  type TransactionInput,
} from "@/lib/validation";
import type { TransactionDTO, TransactionListResult } from "@/types/ledger";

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
  const [sortBy, setSortBy] = React.useState<SortOption>("relevance");

  // Sheets / Modals
  const [statusTarget, setStatusTarget] = React.useState<TransactionDTO | null>(
    null
  );
  const [formOpen, setFormOpen] = React.useState(false);
  const [editingTx, setEditingTx] = React.useState<TransactionDTO | null>(null);

  const abortRef = React.useRef<AbortController | null>(null);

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
        params.set("sort", sortBy);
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
    [
      authenticated,
      debouncedSearch,
      bookFilter,
      pageFilter,
      returnedFilter,
      sortBy,
    ]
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
  const isSearching =
    searchQuery.trim().length > 0 &&
    (loading || searchQuery.trim() !== debouncedSearch);

  const handleLoadMore = React.useCallback(() => {
    if (loading || loadingMore || !hasMore) return;
    void fetchPage(items.length, true);
  }, [fetchPage, hasMore, items.length, loading, loadingMore]);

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
      {/* Unified Sticky Navbar + Search Bar */}
      <div className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-page)]/92 backdrop-blur-md">
        <header className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-3 px-4">
          <div className="flex min-w-0 items-center gap-2">
            <h1 className="truncate text-base font-bold tracking-tight text-[var(--text-primary)] sm:text-lg">
              Gift Box
            </h1>
            <span className="rounded-full bg-[var(--bg-muted)] px-2 py-0.5 text-[10px] font-semibold tabular-nums text-[var(--text-secondary)]">
              {totalMatching}
            </span>
          </div>

          {/* Desktop Action Buttons */}
          <div className="hidden items-center gap-1.5 md:flex">
            <Link
              href="/bulk"
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-muted)]"
            >
              <FileJson className="h-3.5 w-3.5" />
              Bulk Import
            </Link>
            <Button
              type="button"
              size="sm"
              onClick={() => {
                setEditingTx(null);
                setFormOpen(true);
              }}
              className="h-9 rounded-full px-3.5 text-xs"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Entry
            </Button>
            <Link
              href="/profile"
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-muted)]"
            >
              <User className="h-3.5 w-3.5" />
              Profile
            </Link>
          </div>

          {/* Mobile Quick Links */}
          <div className="flex items-center gap-1 md:hidden">
            <Link
              href="/bulk"
              aria-label="Bulk Import"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--bg-muted)]/70 text-[var(--text-primary)] hover:bg-[var(--bg-muted)]"
            >
              <FileJson className="h-4 w-4" />
            </Link>
            <Link
              href="/profile"
              aria-label="Profile & Stats"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--bg-muted)]/70 text-[var(--text-primary)] hover:bg-[var(--bg-muted)]"
            >
              <User className="h-4 w-4" />
            </Link>
          </div>
        </header>

        {/* Sticky Search Bar */}
        <div className="mx-auto max-w-5xl px-4 pb-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name, veettuperu, remarks (fuzzy)..."
              className="h-10 min-h-10 rounded-xl pl-10 pr-10 text-xs sm:text-sm"
            />
            {isSearching ? (
              <span
                aria-label="Searching"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--accent-primary)]"
              >
                <Loader2 className="h-4 w-4 animate-spin" />
              </span>
            ) : searchQuery ? (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setDebouncedSearch("");
                }}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            ) : null}
          </div>
        </div>
      </div>

      <main className="mx-auto max-w-5xl space-y-3 px-4 pt-3">
        {/* Filter Controls */}
        <section className="space-y-2">
          <div className="flex items-center gap-2">
            <Input
              type="number"
              inputMode="numeric"
              min={1}
              value={pageFilter}
              onChange={(e) => setPageFilter(e.target.value)}
              placeholder="Pg #"
              className="h-10 min-h-10 w-20 text-xs"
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
                  className={`min-h-8 flex-1 rounded-lg px-3 text-xs font-medium transition cursor-pointer sm:flex-initial ${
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

          {/* Book Filter Pills + Glassmorphic Sort + Clear Filters */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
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
                  className={`min-h-8 rounded-xl border px-2.5 text-xs font-medium backdrop-blur-md transition cursor-pointer ${
                    bookFilter === b.id
                      ? "border-[var(--accent-primary)] bg-[var(--accent-primary)]/12 text-[var(--text-primary)]"
                      : "border-[var(--border-subtle)]/80 bg-[color-mix(in_srgb,var(--bg-card)_78%,transparent)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {b.label}
                </button>
              ))}

              <div className="relative inline-flex items-center">
                <ArrowUpDown className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[var(--text-secondary)]" />
                <select
                  aria-label="Sort entries"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortOption)}
                  className="min-h-8 appearance-none rounded-xl border border-[var(--border-subtle)]/80 bg-[color-mix(in_srgb,var(--bg-card)_78%,transparent)] pl-7 pr-6 text-xs font-medium text-[var(--text-primary)] backdrop-blur-md focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]/40 cursor-pointer"
                >
                  <option value="relevance">
                    {debouncedSearch ? "Sort: Best Match" : "Sort: Page #"}
                  </option>
                  <option value="amount-desc">Amount: High → Low</option>
                  <option value="amount-asc">Amount: Low → High</option>
                  <option value="name-asc">Name: A → Z</option>
                  <option value="name-desc">Name: Z → A</option>
                  <option value="recent">Recently Added</option>
                </select>
              </div>
            </div>

            {(searchQuery ||
              pageFilter ||
              bookFilter !== "all" ||
              returnedFilter !== "all" ||
              sortBy !== "relevance") && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setDebouncedSearch("");
                  setPageFilter("");
                  setBookFilter("all");
                  setReturnedFilter("all");
                  setSortBy("relevance");
                }}
                className="min-h-8 rounded-xl px-2.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                Reset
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
