"use client";

import * as React from "react";
import { Download, Lock, RotateCcw, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { DEFAULT_SETTINGS, type LedgerSettings } from "@/lib/validation";

interface SettingsPanelProps {
  settings: LedgerSettings;
  onChange: (next: LedgerSettings) => void;
  onLockWorkspace: () => Promise<void>;
  onDeduplicate?: () => Promise<number>;
}

const THEMES: Array<{
  id: LedgerSettings["theme"];
  label: string;
  swatch: string;
}> = [
  { id: "system", label: "System (Auto)", swatch: "#065f46" },
  { id: "emerald-kerala", label: "Emerald Kerala", swatch: "#065f46" },
  { id: "monochrome", label: "Minimal Mono", swatch: "#0f172a" },
  { id: "warm-terracotta", label: "Warm Terracotta", swatch: "#c2410c" },
  { id: "midnight-oled", label: "Midnight OLED", swatch: "#000000" },
];

export function SettingsPanel({
  settings,
  onChange,
  onLockWorkspace,
  onDeduplicate,
}: SettingsPanelProps) {
  const [dedupeMsg, setDedupeMsg] = React.useState<string | null>(null);
  const [deduping, setDeduping] = React.useState(false);
  const [confirmDedupeOpen, setConfirmDedupeOpen] = React.useState(false);

  const handleDedupe = async () => {
    if (!onDeduplicate) return;
    setDeduping(true);
    setDedupeMsg(null);
    try {
      const removed = await onDeduplicate();
      setDedupeMsg(
        removed > 0
          ? `Cleaned up ${removed} duplicate ${removed === 1 ? "entry" : "entries"}`
          : "No duplicate entries found"
      );
    } catch {
      setDedupeMsg("Failed to check duplicates");
    } finally {
      setDeduping(false);
      setConfirmDedupeOpen(false);
    }
  };

  const update = <K extends keyof LedgerSettings>(
    key: K,
    value: LedgerSettings[K]
  ) => {
    onChange({ ...settings, [key]: value });
  };

  return (
    <section className="space-y-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 sm:p-5">
      <div>
        <h2 className="text-base font-semibold text-[var(--text-primary)]">
          Appearance, Fields & Backup
        </h2>
        <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
          Preferences apply instantly and sync across sessions
        </p>
      </div>

      {/* Theme & Accent Palette */}
      <div className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
          Theme & Palette
        </p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {THEMES.map((t) => {
            const active = settings.theme === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => update("theme", t.id)}
                className={`flex min-h-11 items-center gap-2.5 rounded-xl border px-3 py-2 text-left text-xs font-medium transition cursor-pointer ${
                  active
                    ? "border-[var(--accent-primary)] bg-[var(--accent-primary)]/10 text-[var(--text-primary)]"
                    : "border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]"
                }`}
              >
                <span
                  className="h-4 w-4 shrink-0 rounded-full border border-black/10"
                  style={{ backgroundColor: t.swatch }}
                />
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Density & Currency Format */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            Card Density
          </p>
          <div className="flex rounded-xl border border-[var(--border-subtle)] p-1">
            {(["comfortable", "compact"] as const).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => update("density", d)}
                className={`min-h-9 flex-1 rounded-lg text-xs font-medium capitalize transition cursor-pointer ${
                  settings.density === d
                    ? "bg-[var(--accent-primary)] text-[var(--accent-primary-fg)]"
                    : "text-[var(--text-secondary)]"
                }`}
              >
                {d}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            Number Format
          </p>
          <div className="flex rounded-xl border border-[var(--border-subtle)] p-1">
            {(
              [
                { id: "en-IN", label: "₹1,00,000" },
                { id: "plain", label: "₹100000" },
              ] as const
            ).map((fmt) => (
              <button
                key={fmt.id}
                type="button"
                onClick={() => update("currencyFormat", fmt.id)}
                className={`min-h-9 flex-1 rounded-lg text-xs font-medium transition cursor-pointer ${
                  settings.currencyFormat === fmt.id
                    ? "bg-[var(--accent-primary)] text-[var(--accent-primary-fg)]"
                    : "text-[var(--text-secondary)]"
                }`}
              >
                {fmt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Custom Color Indicators */}
      <div className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
          Status Badge Colors
        </p>
        <div className="grid grid-cols-2 gap-3">
          <label className="flex min-h-11 items-center justify-between rounded-xl border border-[var(--border-subtle)] px-3 py-2 text-xs font-medium text-[var(--text-primary)]">
            <span>Returned (Yes)</span>
            <input
              type="color"
              value={settings.returnedYesColor}
              onChange={(e) => update("returnedYesColor", e.target.value)}
              className="h-7 w-9 cursor-pointer rounded border-0 bg-transparent p-0"
            />
          </label>
          <label className="flex min-h-11 items-center justify-between rounded-xl border border-[var(--border-subtle)] px-3 py-2 text-xs font-medium text-[var(--text-primary)]">
            <span>Pending (No)</span>
            <input
              type="color"
              value={settings.returnedNoColor}
              onChange={(e) => update("returnedNoColor", e.target.value)}
              className="h-7 w-9 cursor-pointer rounded border-0 bg-transparent p-0"
            />
          </label>
        </div>
      </div>

      {/* Visible Fields Toggle */}
      <div className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
          Mobile Card Fields
        </p>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <label className="flex min-h-11 cursor-pointer items-center justify-between rounded-xl border border-[var(--border-subtle)] px-3.5 py-2 text-sm text-[var(--text-primary)]">
            <span>Show House Name / Address</span>
            <input
              type="checkbox"
              checked={settings.showAddress}
              onChange={(e) => update("showAddress", e.target.checked)}
              className="h-5 w-5 accent-[var(--accent-primary)]"
            />
          </label>
          <label className="flex min-h-11 cursor-pointer items-center justify-between rounded-xl border border-[var(--border-subtle)] px-3.5 py-2 text-sm text-[var(--text-primary)]">
            <span>Show Remarks</span>
            <input
              type="checkbox"
              checked={settings.showRemarks}
              onChange={(e) => update("showRemarks", e.target.checked)}
              className="h-5 w-5 accent-[var(--accent-primary)]"
            />
          </label>
        </div>
      </div>

      {/* 1-Click Backup Export & Duplicate Cleanup */}
      <div className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
          Backup & Maintenance
        </p>
        <div className="grid grid-cols-2 gap-2.5">
          <a
            href="/api/export?format=json"
            className="flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 px-3 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-muted)]"
          >
            <Download className="h-4 w-4" />
            Export JSON
          </a>
          <a
            href="/api/export?format=csv"
            className="flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 px-3 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-muted)]"
          >
            <Download className="h-4 w-4" />
            Export CSV
          </a>
        </div>
        {onDeduplicate && (
          <div className="pt-1">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={deduping}
              onClick={() => setConfirmDedupeOpen(true)}
              className="w-full"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {deduping ? "Scanning..." : "Remove Duplicate Entries"}
            </Button>
            {dedupeMsg && (
              <p className="mt-1.5 text-center text-xs font-medium text-[var(--text-secondary)]">
                {dedupeMsg}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Footer Actions */}
      <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-4">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => onChange(DEFAULT_SETTINGS)}
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset Defaults
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void onLockWorkspace()}
        >
          <Lock className="h-3.5 w-3.5" />
          Lock Workspace
        </Button>
      </div>

      <ConfirmDialog
        open={confirmDedupeOpen}
        title="Remove Duplicate Entries?"
        description="This will scan active entries and soft-delete exact duplicates, keeping the earliest record."
        confirmLabel="Yes, Clean Up"
        variant="danger"
        busy={deduping}
        onCancel={() => setConfirmDedupeOpen(false)}
        onConfirm={() => void handleDedupe()}
      />
    </section>
  );
}
