"use client";

import * as React from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Sheet } from "@/components/ui/sheet";
import { TransactionInputSchema, type TransactionInput } from "@/lib/validation";
import type { TransactionDTO } from "@/types/ledger";

interface TransactionFormSheetProps {
  open: boolean;
  editing: TransactionDTO | null;
  defaultBookNumber: 1 | 2;
  defaultPageNumber: number;
  onClose: () => void;
  onSubmit: (input: TransactionInput, editingId?: string) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
}

export function TransactionFormSheet({
  open,
  editing,
  defaultBookNumber,
  defaultPageNumber,
  onClose,
  onSubmit,
  onDelete,
}: TransactionFormSheetProps) {
  const [name, setName] = React.useState(editing?.name ?? "");
  const [address, setAddress] = React.useState(editing?.address ?? "");
  const [amount, setAmount] = React.useState(
    editing ? String(editing.amount) : ""
  );
  const [bookNumber, setBookNumber] = React.useState<1 | 2>(
    editing?.bookNumber === 2 ? 2 : defaultBookNumber
  );
  const [pageNumber, setPageNumber] = React.useState(
    editing ? String(editing.pageNumber) : String(defaultPageNumber)
  );
  const [remarks, setRemarks] = React.useState(editing?.remarks ?? "");
  const [returned, setReturned] = React.useState(editing?.returned ?? false);
  const [returnedAmount, setReturnedAmount] = React.useState(
    editing?.returned
      ? String(
          editing.returnedAmount > 0 ? editing.returnedAmount : editing.amount
        )
      : ""
  );
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [pendingUpdate, setPendingUpdate] = React.useState<TransactionInput | null>(
    null
  );
  const [confirmDeleteOpen, setConfirmDeleteOpen] = React.useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const parsed = TransactionInputSchema.safeParse({
      name,
      address,
      amount: amount === "" ? -1 : Number(amount),
      bookNumber,
      pageNumber: pageNumber === "" ? 0 : Number(pageNumber),
      remarks,
      returned,
      returnedAmount: returned
        ? returnedAmount === ""
          ? Number(amount || 0)
          : Number(returnedAmount)
        : 0,
    });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Please check the fields");
      return;
    }

    if (editing) {
      setPendingUpdate(parsed.data);
      return;
    }

    setSaving(true);
    try {
      await onSubmit(parsed.data);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save entry");
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmedUpdate = async () => {
    if (!editing || !pendingUpdate) return;
    setSaving(true);
    try {
      await onSubmit(pendingUpdate, editing.id);
      setPendingUpdate(null);
      onClose();
    } catch (err) {
      setPendingUpdate(null);
      setError(err instanceof Error ? err.message : "Failed to update entry");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!editing || !onDelete) return;
    setSaving(true);
    try {
      await onDelete(editing.id);
      setConfirmDeleteOpen(false);
      onClose();
    } catch (err) {
      setConfirmDeleteOpen(false);
      setError(err instanceof Error ? err.message : "Failed to delete entry");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={editing ? "Edit Kuri Entry" : "Add Kuri Entry"}
      subtitle="Record gift details from the physical notebook"
    >
      <form onSubmit={handleSubmit} className="space-y-3.5">
        {error && (
          <p className="rounded-xl bg-red-500/10 px-3 py-2 text-xs font-medium text-red-600 dark:text-red-400">
            {error}
          </p>
        )}

        <div className="space-y-1">
          <label className="text-xs font-medium text-[var(--text-secondary)]">
            Name *
          </label>
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Rajan Nair"
            maxLength={120}
            required
          />
        </div>

        <div className="space-y-1">
          <label className="text-xs font-medium text-[var(--text-secondary)]">
            House Name / Place (Veettuperu)
          </label>
          <Input
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="e.g. Sreeragam, Palakkad"
            maxLength={200}
          />
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          <div className="space-y-1">
            <label className="text-xs font-medium text-[var(--text-secondary)]">
              Amount (₹) *
            </label>
            <Input
              type="number"
              inputMode="numeric"
              min={0}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="1001"
              required
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-[var(--text-secondary)]">
              Book *
            </label>
            <div className="flex min-h-11 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-1">
              {([1, 2] as const).map((b) => (
                <button
                  key={b}
                  type="button"
                  onClick={() => setBookNumber(b)}
                  className={`flex-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                    bookNumber === b
                      ? "bg-[var(--accent-primary)] text-[var(--accent-primary-fg)]"
                      : "text-[var(--text-secondary)]"
                  }`}
                >
                  B{b}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-[var(--text-secondary)]">
              Page # *
            </label>
            <Input
              type="number"
              inputMode="numeric"
              min={1}
              value={pageNumber}
              onChange={(e) => setPageNumber(e.target.value)}
              required
            />
          </div>
        </div>

        <div className="space-y-1">
          <label className="text-xs font-medium text-[var(--text-secondary)]">
            Remarks
          </label>
          <Input
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
            placeholder="e.g. Gold coin, Cousin, Returned info"
            maxLength={300}
          />
        </div>

        <label className="flex min-h-11 cursor-pointer items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 px-3.5 py-2">
          <span className="text-sm font-medium text-[var(--text-primary)]">
            Already Returned?
          </span>
          <input
            type="checkbox"
            checked={returned}
            onChange={(e) => {
              const checked = e.target.checked;
              setReturned(checked);
              if (checked && returnedAmount === "" && amount !== "") {
                setReturnedAmount(amount);
              }
            }}
            className="h-5 w-5 accent-[var(--accent-primary)]"
          />
        </label>

        {returned && (
          <div className="space-y-1">
            <label className="text-xs font-medium text-[var(--text-secondary)]">
              Returned Amount (₹)
            </label>
            <Input
              type="number"
              inputMode="numeric"
              min={0}
              value={returnedAmount}
              onChange={(e) => setReturnedAmount(e.target.value)}
              placeholder={amount || "0"}
            />
          </div>
        )}

        <div className="flex items-center justify-between gap-2 pt-2">
          {editing && onDelete ? (
            <Button
              type="button"
              variant="danger"
              size="sm"
              disabled={saving}
              onClick={() => setConfirmDeleteOpen(true)}
            >
              <Trash2 className="h-4 w-4" />
              Delete
            </Button>
          ) : (
            <span />
          )}

          <div className="flex gap-2">
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Saving..." : editing ? "Update" : "Save Entry"}
            </Button>
          </div>
        </div>
      </form>

      <ConfirmDialog
        open={Boolean(pendingUpdate)}
        title="Confirm Update"
        description={`Save changes to ${editing?.name ?? "this entry"}?`}
        confirmLabel="Yes, Update"
        busy={saving}
        onCancel={() => setPendingUpdate(null)}
        onConfirm={() => void handleConfirmedUpdate()}
      />

      <ConfirmDialog
        open={confirmDeleteOpen}
        title="Confirm Delete"
        description={`Soft-delete ${editing?.name ?? "this entry"} from the ledger?`}
        confirmLabel="Yes, Delete"
        variant="danger"
        busy={saving}
        onCancel={() => setConfirmDeleteOpen(false)}
        onConfirm={() => void handleDelete()}
      />
    </Sheet>
  );
}
