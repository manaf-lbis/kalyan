"use client";

import * as React from "react";
import { ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { applyThemeToDocument, loadLocalSettings } from "@/lib/theme";

interface OAuthAuthorizeClientProps {
  initialAuthenticated: boolean;
  clientId: string;
  redirectUri: string;
  state: string;
  codeChallenge: string;
  codeChallengeMethod: string;
}

export function OAuthAuthorizeClient({
  initialAuthenticated,
  clientId,
  redirectUri,
  state,
  codeChallenge,
  codeChallengeMethod,
}: OAuthAuthorizeClientProps) {
  const [pin, setPin] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    const s = loadLocalSettings();
    applyThemeToDocument(s.theme);
  }, []);

  const handleApprove = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/oauth/authorize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientId,
          redirectUri,
          state,
          codeChallenge,
          codeChallengeMethod,
          ...(initialAuthenticated ? {} : { pin }),
        }),
      });
      const data = (await res.json()) as {
        redirectTo?: string;
        error?: string;
      };
      if (!res.ok || !data.redirectTo) {
        setError(data.error ?? "Authorization failed");
        setSubmitting(false);
        return;
      }
      window.location.href = data.redirectTo;
    } catch {
      setError("Network error. Please try again.");
      setSubmitting(false);
    }
  };

  if (!clientId || !redirectUri) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[var(--bg-page)] p-5">
        <div className="w-full max-w-sm rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6 text-center">
          <h1 className="text-base font-bold text-[var(--text-primary)]">
            Invalid OAuth Request
          </h1>
          <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
            Missing client_id or redirect_uri parameter.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh items-center justify-center bg-[var(--bg-page)] p-5">
      <form
        onSubmit={handleApprove}
        className="w-full max-w-sm space-y-5 rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6 shadow-xl"
      >
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--accent-primary)]/12 text-[var(--accent-primary)]">
            <ShieldCheck className="h-5 w-5" />
          </span>
          <div>
            <h1 className="text-base font-bold text-[var(--text-primary)]">
              Authorize AI Access
            </h1>
            <p className="text-xs text-[var(--text-secondary)]">
              Gift Box · Choonad (Read-Only)
            </p>
          </div>
        </div>

        <div className="space-y-1.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/40 p-3.5 text-xs text-[var(--text-secondary)]">
          <p className="font-semibold text-[var(--text-primary)]">
            Permissions requested:
          </p>
          <ul className="list-disc space-y-1 pl-4">
            <li>Search & read Gift Box ledger entries</li>
            <li>View summary stats (Received, Returned, Pending)</li>
            <li>No permission to add, edit, or delete entries</li>
          </ul>
        </div>

        {!initialAuthenticated && (
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[var(--text-secondary)]">
              Enter 6-digit Workspace PIN to Approve
            </label>
            <Input
              type="password"
              inputMode="numeric"
              maxLength={6}
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              placeholder="••••••"
              required
            />
          </div>
        )}

        {error && (
          <p className="rounded-xl bg-red-500/10 px-3 py-2 text-xs font-medium text-red-600 dark:text-red-400">
            {error}
          </p>
        )}

        <Button type="submit" disabled={submitting} className="w-full">
          {submitting ? "Connecting..." : "Approve & Connect"}
        </Button>
      </form>
    </div>
  );
}
