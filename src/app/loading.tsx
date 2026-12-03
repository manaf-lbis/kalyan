export default function Loading() {
  return (
    <div className="min-h-dvh bg-[var(--bg-page)] px-4 pt-4">
      <div className="mx-auto max-w-5xl space-y-4">
        <div className="h-14 animate-pulse rounded-2xl bg-[var(--bg-muted)]/70" />
        <div className="h-10 animate-pulse rounded-xl bg-[var(--bg-muted)]/60" />
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="h-24 animate-pulse rounded-2xl border border-[var(--border-subtle)]/60 bg-[var(--bg-card)]/60 backdrop-blur-md"
            />
          ))}
        </div>
      </div>
    </div>
  );
}
