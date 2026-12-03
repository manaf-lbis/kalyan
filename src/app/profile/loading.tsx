export default function ProfileLoading() {
  return (
    <div className="min-h-dvh bg-[var(--bg-page)] px-4 pt-4">
      <div className="mx-auto max-w-4xl space-y-4">
        <div className="h-14 animate-pulse rounded-2xl bg-[var(--bg-muted)]/70" />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div className="col-span-2 h-32 animate-pulse rounded-2xl bg-[var(--bg-card)]/60 sm:col-span-1" />
          <div className="h-32 animate-pulse rounded-2xl bg-[var(--bg-card)]/60" />
          <div className="h-32 animate-pulse rounded-2xl bg-[var(--bg-card)]/60" />
        </div>
        <div className="h-48 animate-pulse rounded-2xl bg-[var(--bg-card)]/60" />
      </div>
    </div>
  );
}
