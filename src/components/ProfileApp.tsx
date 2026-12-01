"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowLeft, BookOpen, User } from "lucide-react";
import { BulkPastePanel } from "@/components/BulkPastePanel";
import { PinLockScreen } from "@/components/PinLockScreen";
import { SettingsPanel } from "@/components/SettingsPanel";
import {
  DEFAULT_SETTINGS,
  SettingsSchema,
  type LedgerSettings,
} from "@/lib/validation";

const SETTINGS_STORAGE_KEY = "kalyana-kuri-settings-v1";

interface ProfileAppProps {
  initialAuthenticated: boolean;
}

export function ProfileApp({ initialAuthenticated }: ProfileAppProps) {
  const [authenticated, setAuthenticated] = React.useState(initialAuthenticated);
  const [settings, setSettings] = React.useState<LedgerSettings>(DEFAULT_SETTINGS);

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
                Profile & Bulk Entry
              </h1>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Bulk JSON import, preferences & database backup
              </p>
            </div>
          </div>

          <Link
            href="/"
            className="hidden min-h-11 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-muted)] md:inline-flex"
          >
            <BookOpen className="h-4 w-4" />
            Ledger
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-5 px-4 pt-4">
        <BulkPastePanel settings={settings} />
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
        <div className="mx-auto flex max-w-md items-center gap-2.5">
          <Link
            href="/"
            className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] text-xs font-semibold text-[var(--text-primary)]"
          >
            <BookOpen className="h-4 w-4" />
            Ledger
          </Link>
          <span className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--accent-primary)] text-xs font-semibold text-[var(--accent-primary-fg)]">
            <User className="h-4 w-4" />
            Profile
          </span>
        </div>
      </nav>
    </div>
  );
}
