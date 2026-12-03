export default function BulkLoading() {
  return (
    <div className="min-h-dvh bg-[var(--bg-page)] px-4 pt-4">
      <div className="mx-auto max-w-4xl space-y-4">
        <div className="h-14 animate-pulse rounded-2xl bg-[var(--bg-muted)]/70" />
        <div className="h-40 animate-pulse rounded-2xl bg-[var(--bg-card)]/60" />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="h-36 animate-pulse rounded-2xl bg-[var(--bg-card)]/60" />
          <div className="h-36 animate-pulse rounded-2xl bg-[var(--bg-card)]/60" />
        </div>
      </div>
    </div>
  );
}
