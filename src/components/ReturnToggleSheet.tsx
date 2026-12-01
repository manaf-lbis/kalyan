"use client";

import * as React from "react";
import { Check, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet } from "@/components/ui/sheet";
import { formatCurrency } from "@/lib/format";
import type { LedgerSettings } from "@/lib/validation";
import type { TransactionDTO } from "@/types/ledger";

interface ReturnToggleSheetProps {
  transaction: TransactionDTO | null;
  settings: LedgerSettings;
  onClose: () => void;
  onConfirm: (
    tx: TransactionDTO,
    returned: boolean,
    remarks: string
  ) => Promise<void>;
}

export function ReturnToggleSheet({
  transaction,
  settings,
  onClose,
  onConfirm,
}: ReturnToggleSheetProps) {
  const [returned, setReturned] = React.useState(transaction?.returned ?? false);
  const [remarks, setRemarks] = React.useState(transaction?.remarks ?? "");
  const [saving, setSaving] = React.useState(false);

  if (!transaction) return null;

  const handleSave = async (nextReturned: boolean) => {
    setSaving(true);
    try {
      await onConfirm(transaction, nextReturned, remarks.trim());
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet
      open={Boolean(transaction)}
      onClose={onClose}
      title="Returned? (Yes / No)"
      subtitle={`${transaction.name} · ${formatCurrency(
        transaction.amount,
        settings.currencyFormat
      )} · Page ${transaction.pageNumber}`}
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            disabled={saving}
            onClick={() => {
              setReturned(true);
              void handleSave(true);
            }}
            className={`flex min-h-12 items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-semibold transition active:scale-[0.98] cursor-pointer ${
              returned
                ? "border-transparent text-white shadow-sm"
                : "border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)] hover:bg-[var(--bg-muted)]"
            }`}
            style={
              returned
                ? { backgroundColor: settings.returnedYesColor }
                : undefined
            }
          >
            <Check className="h-4 w-4" />
            Yes · Returned
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={() => {
              setReturned(false);
              void handleSave(false);
            }}
            className={`flex min-h-12 items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-semibold transition active:scale-[0.98] cursor-pointer ${
              !returned
                ? "border-transparent text-white shadow-sm"
                : "border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)] hover:bg-[var(--bg-muted)]"
            }`}
            style={
              !returned
                ? { backgroundColor: settings.returnedNoColor }
                : undefined
            }
          >
            <Clock className="h-4 w-4" />
            No · Pending
          </button>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="quick-remarks"
            className="text-xs font-medium text-[var(--text-secondary)]"
          >
            Optional Remarks
          </label>
          <Input
            id="quick-remarks"
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
            maxLength={300}
            placeholder={`e.g. Returned ₹${transaction.amount} at marriage`}
          />
          <div className="flex flex-wrap gap-1.5 pt-1">
            {[
              `Returned ₹${transaction.amount} at marriage`,
              "Returned in cash",
              "Adjusted in family function",
            ].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setRemarks(preset)}
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-muted)] px-2.5 py-1 text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                {preset}
              </button>
            ))}
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="button"
            disabled={saving}
            onClick={() => void handleSave(returned)}
          >
            {saving ? "Saving..." : "Save Status"}
          </Button>
        </div>
      </div>
    </Sheet>
  );
}
