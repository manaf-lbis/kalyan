"use client";

import * as React from "react";
import { Delete, Lock, ShieldCheck } from "lucide-react";
import { applyThemeToDocument, loadLocalSettings } from "@/lib/theme";

interface PinLockScreenProps {
  onUnlocked: () => void;
}

const KEYPAD_KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "clear", "0", "back"] as const;

export function PinLockScreen({ onUnlocked }: PinLockScreenProps) {
  const [pin, setPin] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    const s = loadLocalSettings();
    applyThemeToDocument(s.theme);
    if (s.theme !== "system") return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const handler = () => applyThemeToDocument("system");
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);

  const submitPin = React.useCallback(
    async (candidate: string) => {
      setSubmitting(true);
      setError(null);
      try {
        const res = await fetch("/api/auth/pin", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ pin: candidate }),
        });
        const data = (await res.json()) as { unlocked?: boolean; error?: string };
        if (!res.ok || !data.unlocked) {
          setError(data.error ?? "Incorrect PIN");
          setPin("");
          return;
        }
        onUnlocked();
      } catch {
        setError("Network error. Please try again.");
        setPin("");
      } finally {
        setSubmitting(false);
      }
    },
    [onUnlocked]
  );

  const handleDigit = React.useCallback(
    (digit: string) => {
      if (submitting) return;
      setError(null);
      setPin((prev) => {
        if (prev.length >= 6) return prev;
        const next = prev + digit;
        if (next.length === 6) {
          void submitPin(next);
        }
        return next;
      });
    },
    [submitting, submitPin]
  );

  const handleKeyPress = React.useCallback(
    (key: (typeof KEYPAD_KEYS)[number]) => {
      if (submitting) return;
      if (key === "clear") {
        setPin("");
        setError(null);
      } else if (key === "back") {
        setPin((prev) => prev.slice(0, -1));
        setError(null);
      } else {
        handleDigit(key);
      }
    },
    [handleDigit, submitting]
  );

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) {
        handleDigit(e.key);
      } else if (e.key === "Backspace") {
        setPin((prev) => prev.slice(0, -1));
      } else if (e.key === "Escape") {
        setPin("");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleDigit]);

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-[var(--bg-page)] px-5 py-8">
      <div className="w-full max-w-xs space-y-6 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--accent-primary)]/10 text-[var(--accent-primary)]">
          <Lock className="h-6 w-6" />
        </div>

        <div>
          <h1 className="text-lg font-semibold tracking-tight text-[var(--text-primary)]">
            Gift Box
          </h1>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Enter 6-digit workspace PIN or open your private magic URL
          </p>
        </div>

        {/* 6-dot PIN indicator */}
        <div
          className="flex items-center justify-center gap-3 py-2"
          aria-label={`PIN entered: ${pin.length} of 6 digits`}
        >
          {Array.from({ length: 6 }).map((_, idx) => {
            const filled = idx < pin.length;
            return (
              <span
                key={idx}
                className={`h-3.5 w-3.5 rounded-full border transition-all ${
                  filled
                    ? "scale-110 border-[var(--accent-primary)] bg-[var(--accent-primary)]"
                    : "border-[var(--border-subtle)] bg-[var(--bg-card)]"
                }`}
              />
            );
          })}
        </div>

        {error && (
          <p className="rounded-xl bg-red-500/10 px-3 py-2 text-xs font-medium text-red-600 dark:text-red-400">
            {error}
          </p>
        )}

        {/* Numeric Keypad */}
        <div className="grid grid-cols-3 gap-3">
          {KEYPAD_KEYS.map((key) => {
            if (key === "clear") {
              return (
                <button
                  key={key}
                  type="button"
                  disabled={submitting}
                  onClick={() => handleKeyPress(key)}
                  className="flex min-h-14 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] text-xs font-medium text-[var(--text-secondary)] transition active:scale-95 hover:bg-[var(--bg-muted)]"
                >
                  Clear
                </button>
              );
            }
            if (key === "back") {
              return (
                <button
                  key={key}
                  type="button"
                  disabled={submitting}
                  onClick={() => handleKeyPress(key)}
                  aria-label="Backspace"
                  className="flex min-h-14 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] transition active:scale-95 hover:bg-[var(--bg-muted)]"
                >
                  <Delete className="h-5 w-5" />
                </button>
              );
            }
            return (
              <button
                key={key}
                type="button"
                disabled={submitting}
                onClick={() => handleKeyPress(key)}
                className="flex min-h-14 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] text-xl font-semibold text-[var(--text-primary)] shadow-xs transition active:scale-95 hover:bg-[var(--bg-muted)]"
              >
                {key}
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-center gap-1.5 pt-2 text-[11px] text-[var(--text-secondary)]">
          <ShieldCheck className="h-3.5 w-3.5" />
          <span>Protected by HttpOnly workspace session</span>
        </div>
      </div>
    </div>
  );
}
