export function MovieCardSkeleton() {
  return (
    <div className="animate-pulse">
      <div className="aspect-[2/3] w-full rounded-xl bg-muted" />
      <div className="mt-2 h-3 w-3/4 rounded bg-muted" />
      <div className="mt-1.5 h-3 w-1/2 rounded bg-muted" />
    </div>
  );
}

export function MovieRowSkeleton({ title }: { title?: string }) {
  return (
    <section className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      <div className="mb-3 h-7 w-40 animate-pulse rounded bg-muted">
        {title && <span className="sr-only">{title}</span>}
      </div>
      <div className="flex gap-4 overflow-hidden">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="w-[45%] flex-none sm:w-[30%] md:w-[22%] lg:w-[17%]">
            <MovieCardSkeleton />
          </div>
        ))}
      </div>
    </section>
  );
}

export function HeroSkeleton() {
  return (
    <div className="relative h-[55vh] min-h-[320px] w-full animate-pulse bg-muted/60 sm:h-[70vh]">
      <div className="absolute bottom-8 left-4 right-4 mx-auto max-w-7xl space-y-3 sm:left-6">
        <div className="h-8 w-2/3 max-w-md rounded bg-muted" />
        <div className="h-4 w-1/2 max-w-sm rounded bg-muted" />
        <div className="flex gap-2 pt-2">
          <div className="h-10 w-28 rounded-md bg-muted" />
          <div className="h-10 w-28 rounded-md bg-muted" />
        </div>
      </div>
    </div>
  );
}

export function MovieGridSkeleton({ count = 10 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 lg:gap-6">
      {Array.from({ length: count }).map((_, i) => (
        <MovieCardSkeleton key={i} />
      ))}
    </div>
  );
}
