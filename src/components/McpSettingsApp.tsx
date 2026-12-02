"use client";

import * as React from "react";
import Link from "next/link";
import {
  Activity,
  ArrowLeft,
  Ban,
  BookOpen,
  Check,
  Copy,
  KeyRound,
  RefreshCw,
  Server,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  User,
} from "lucide-react";
import { PinLockScreen } from "@/components/PinLockScreen";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { applyThemeToDocument, loadLocalSettings } from "@/lib/theme";
import { DEFAULT_SETTINGS, type LedgerSettings } from "@/lib/validation";

interface McpLogRow {
  id: string;
  event: string;
  toolName: string;
  status: "success" | "error" | "denied";
  detail: string;
  ip: string;
  createdAt: string;
}

interface McpCredentialsState {
  serverUrl: string;
  oauthTokenUrl: string;
  clientId: string;
  secretPrefix: string;
  clientSecretOnce: string | null;
  isRevoked: boolean;
  revokedAt: string | null;
  lastUsedAt: string | null;
  logs: McpLogRow[];
}

interface McpSettingsAppProps {
  initialAuthenticated: boolean;
}

export function McpSettingsApp({ initialAuthenticated }: McpSettingsAppProps) {
  const [authenticated, setAuthenticated] = React.useState(initialAuthenticated);
  const [settings, setSettings] = React.useState<LedgerSettings>(DEFAULT_SETTINGS);
  const [data, setData] = React.useState<McpCredentialsState | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [busyAction, setBusyAction] = React.useState<string | null>(null);
  const [confirmAction, setConfirmAction] = React.useState<
    "regenerate" | "revoke" | "clear_logs" | null
  >(null);
  const [copiedKey, setCopiedKey] = React.useState<string | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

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

  const fetchCredentials = React.useCallback(async () => {
    if (!authenticated) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/mcp/credentials", { cache: "no-store" });
      if (res.status === 401) {
        setAuthenticated(false);
        return;
      }
      const json = (await res.json()) as McpCredentialsState & {
        error?: string;
      };
      if (!res.ok) {
        setErrorMsg(json.error ?? "Failed to load MCP configuration");
        return;
      }
      setData((prev) => ({
        ...json,
        // Preserve 1-time secret if it was just generated in this session
        clientSecretOnce:
          json.clientSecretOnce ?? prev?.clientSecretOnce ?? null,
      }));
    } catch {
      setErrorMsg("Unable to reach server.");
    } finally {
      setLoading(false);
    }
  }, [authenticated]);

  React.useEffect(() => {
    if (!authenticated) return;
    const timer = setTimeout(() => {
      void fetchCredentials();
    }, 0);
    return () => clearTimeout(timer);
  }, [authenticated, fetchCredentials]);

  const handleCopy = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      setErrorMsg("Clipboard copy failed.");
    }
  };

  const handleAction = async (
    action: "regenerate" | "revoke" | "clear_logs"
  ) => {
    setBusyAction(action);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/mcp/credentials", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const json = (await res.json()) as Partial<McpCredentialsState> & {
        error?: string;
      };
      if (!res.ok) {
        setErrorMsg(json.error ?? "Action failed");
        return;
      }

      if (action === "regenerate") {
        setData((prev) =>
          prev
            ? {
                ...prev,
                clientId: json.clientId ?? prev.clientId,
                secretPrefix: json.secretPrefix ?? prev.secretPrefix,
                clientSecretOnce: json.clientSecretOnce ?? null,
                isRevoked: false,
                revokedAt: null,
              }
            : null
        );
      } else if (action === "revoke") {
        setData((prev) =>
          prev
            ? {
                ...prev,
                clientSecretOnce: null,
                isRevoked: true,
                revokedAt: json.revokedAt ?? new Date().toISOString(),
              }
            : null
        );
      }

      await fetchCredentials();
    } catch {
      setErrorMsg("Network error while performing action.");
    } finally {
      setBusyAction(null);
      setConfirmAction(null);
    }
  };

  if (!authenticated) {
    return <PinLockScreen onUnlocked={() => setAuthenticated(true)} />;
  }

  return (
    <div className="min-h-dvh bg-[var(--bg-page)] pb-24 md:pb-10">
      <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-page)]/92 backdrop-blur-md">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <Link
              href="/profile"
              aria-label="Back to Profile"
              className="flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)] hover:bg-[var(--bg-muted)]"
            >
              <ArrowLeft className="h-5 w-5" />
            </Link>
            <div>
              <h1 className="text-base font-bold tracking-tight text-[var(--text-primary)] sm:text-lg">
                MCP Server & OAuth
              </h1>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Connect external LLMs securely via OAuth 2.0
              </p>
            </div>
          </div>

          <div className="hidden items-center gap-2 md:flex">
            <Link
              href="/"
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-muted)]"
            >
              <BookOpen className="h-4 w-4" />
              Ledger
            </Link>
            <Link
              href="/profile"
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-muted)]"
            >
              <User className="h-4 w-4" />
              Profile
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-5 px-4 pt-4">
        {errorMsg && (
          <div className="rounded-xl bg-red-500/10 px-3.5 py-2.5 text-xs font-medium text-red-600 dark:text-red-400">
            {errorMsg}
          </div>
        )}

        {/* Server Endpoints & OAuth Credentials Card */}
        <section className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent-primary)]/12 text-[var(--accent-primary)]">
                <Server className="h-4 w-4" />
              </span>
              <div>
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  Connection & OAuth 2.0 Credentials
                </h2>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  Client credentials grant (`client_credentials`)
                </p>
              </div>
            </div>

            {data && (
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${
                  data.isRevoked
                    ? "bg-red-500/12 text-red-600 dark:text-red-400"
                    : "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
                }`}
              >
                {data.isRevoked ? (
                  <>
                    <ShieldAlert className="h-3.5 w-3.5" />
                    Revoked
                  </>
                ) : (
                  <>
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Active
                  </>
                )}
              </span>
            )}
          </div>

          {loading && !data ? (
            <div className="h-40 animate-pulse rounded-xl bg-[var(--bg-muted)]" />
          ) : data ? (
            <div className="space-y-3">
              {/* Server URL */}
              <div className="space-y-1">
                <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-secondary)]">
                  MCP Server URL
                </span>
                <div className="flex items-center gap-2">
                  <code className="flex-1 truncate rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/50 px-3 py-2.5 font-mono text-xs text-[var(--text-primary)]">
                    {data.serverUrl}
                  </code>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label="Copy Server URL"
                    onClick={() => void handleCopy("serverUrl", data.serverUrl)}
                  >
                    {copiedKey === "serverUrl" ? (
                      <Check className="h-4 w-4 text-emerald-600" />
                    ) : (
                      <Copy className="h-4 w-4" />
                    )}
                  </Button>
                </div>
              </div>

              {/* OAuth Token URL */}
              <div className="space-y-1">
                <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-secondary)]">
                  OAuth Token Endpoint
                </span>
                <div className="flex items-center gap-2">
                  <code className="flex-1 truncate rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/50 px-3 py-2.5 font-mono text-xs text-[var(--text-primary)]">
                    {data.oauthTokenUrl}
                  </code>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label="Copy OAuth URL"
                    onClick={() =>
                      void handleCopy("oauthUrl", data.oauthTokenUrl)
                    }
                  >
                    {copiedKey === "oauthUrl" ? (
                      <Check className="h-4 w-4 text-emerald-600" />
                    ) : (
                      <Copy className="h-4 w-4" />
                    )}
                  </Button>
                </div>
              </div>

              {/* Client ID */}
              <div className="space-y-1">
                <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-secondary)]">
                  OAuth Client ID
                </span>
                <div className="flex items-center gap-2">
                  <code className="flex-1 truncate rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/50 px-3 py-2.5 font-mono text-xs text-[var(--text-primary)]">
                    {data.clientId}
                  </code>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label="Copy Client ID"
                    onClick={() => void handleCopy("clientId", data.clientId)}
                  >
                    {copiedKey === "clientId" ? (
                      <Check className="h-4 w-4 text-emerald-600" />
                    ) : (
                      <Copy className="h-4 w-4" />
                    )}
                  </Button>
                </div>
              </div>

              {/* Client Secret */}
              <div className="space-y-1">
                <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-secondary)]">
                  OAuth Client Secret
                </span>
                {data.clientSecretOnce ? (
                  <div className="space-y-1.5 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3">
                    <div className="flex items-center gap-2">
                      <code className="flex-1 truncate font-mono text-xs font-semibold text-[var(--text-primary)]">
                        {data.clientSecretOnce}
                      </code>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          void handleCopy(
                            "clientSecret",
                            data.clientSecretOnce ?? ""
                          )
                        }
                      >
                        {copiedKey === "clientSecret" ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            Copy Secret
                          </>
                        )}
                      </Button>
                    </div>
                    <p className="text-[11px] font-medium text-amber-700 dark:text-amber-300">
                      Shown once for security. Stored hashed (scrypt) on the
                      server — regenerate if lost.
                    </p>
                  </div>
                ) : (
                  <div className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/50 px-3 py-2.5 font-mono text-xs text-[var(--text-secondary)]">
                    <span>{data.secretPrefix}••••••••••••••••••••</span>
                    <span className="text-[10px]">Hashed (scrypt)</span>
                  </div>
                )}
              </div>

              {/* Regenerate / Revoke Actions */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3">
                <span className="text-[11px] text-[var(--text-secondary)]">
                  {data.lastUsedAt
                    ? `Last used: ${new Date(data.lastUsedAt).toLocaleString()}`
                    : "Never used yet"}
                </span>

                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={busyAction !== null}
                    onClick={() => setConfirmAction("regenerate")}
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                    {busyAction === "regenerate"
                      ? "Regenerating..."
                      : "Regenerate Secret"}
                  </Button>

                  {!data.isRevoked && (
                    <Button
                      type="button"
                      variant="danger"
                      size="sm"
                      disabled={busyAction !== null}
                      onClick={() => setConfirmAction("revoke")}
                    >
                      <Ban className="h-3.5 w-3.5" />
                      {busyAction === "revoke" ? "Revoking..." : "Revoke"}
                    </Button>
                  )}
                </div>
              </div>
            </div>
          ) : null}
        </section>

        {/* Exposed Tools (Read-Only) */}
        <section className="space-y-2.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Exposed MCP Tools
            </h2>
            <span className="rounded-full bg-[var(--accent-primary)]/12 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent-primary)]">
              Read-Only · Fetch Only
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {["search_ledger", "get_ledger_stats", "export_ledger_json"].map(
              (tool) => (
                <span
                  key={tool}
                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 px-2.5 py-1 font-mono text-xs text-[var(--text-primary)]"
                >
                  {tool}
                </span>
              )
            )}
          </div>
        </section>

        {/* Audit Logs */}
        <section className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-[var(--accent-primary)]" />
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                MCP Activity Logs
              </h2>
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={loading}
                onClick={() => void fetchCredentials()}
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
                />
                Refresh
              </Button>
              {data && data.logs.length > 0 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={busyAction !== null}
                  onClick={() => setConfirmAction("clear_logs")}
                  className="text-red-600 hover:bg-red-500/10 hover:text-red-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Clear
                </Button>
              )}
            </div>
          </div>

          {!data || data.logs.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[var(--border-subtle)] py-8 text-center text-xs text-[var(--text-secondary)]">
              No MCP activity recorded yet.
            </p>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)]">
              {data.logs.map((log) => (
                <div
                  key={log.id}
                  className="flex flex-col gap-1 px-3.5 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                          log.status === "success"
                            ? "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
                            : log.status === "denied"
                              ? "bg-amber-500/12 text-amber-600 dark:text-amber-400"
                              : "bg-red-500/12 text-red-600 dark:text-red-400"
                        }`}
                      >
                        {log.status}
                      </span>
                      <span className="font-mono font-semibold text-[var(--text-primary)]">
                        {log.toolName || log.event}
                      </span>
                    </div>
                    <p className="truncate text-[var(--text-secondary)]">
                      {log.detail}
                    </p>
                  </div>

                  <div className="shrink-0 text-left text-[11px] text-[var(--text-secondary)] sm:text-right">
                    <p>{new Date(log.createdAt).toLocaleString()}</p>
                    <p className="font-mono text-[10px] opacity-75">
                      IP: {log.ip}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>

      <ConfirmDialog
        open={confirmAction !== null}
        title={
          confirmAction === "regenerate"
            ? "Regenerate MCP Credentials?"
            : confirmAction === "revoke"
              ? "Revoke MCP Access?"
              : "Clear MCP Activity Logs?"
        }
        description={
          confirmAction === "regenerate"
            ? "Your previous Client ID & Secret will stop working immediately."
            : confirmAction === "revoke"
              ? "All connected LLMs and OAuth tokens will be blocked immediately."
              : "This will permanently clear all recorded MCP audit logs."
        }
        confirmLabel={
          confirmAction === "regenerate"
            ? "Yes, Regenerate"
            : confirmAction === "revoke"
              ? "Yes, Revoke"
              : "Yes, Clear"
        }
        variant={confirmAction === "regenerate" ? "primary" : "danger"}
        busy={busyAction !== null}
        onCancel={() => setConfirmAction(null)}
        onConfirm={() => {
          if (confirmAction) void handleAction(confirmAction);
        }}
      />
    </div>
  );
}
