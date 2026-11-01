import { Star, X } from "lucide-react";
import { useState } from "react";
import { useUserRating } from "@/lib/watch-progress";

const LABELS: Record<number, string> = {
  1: "Juda yomon",
  2: "Yomon",
  3: "Zerikarli",
  4: "O'rtacha emas",
  5: "O'rtacha",
  6: "Yaxshi",
  7: "Juda yaxshi",
  8: "Ajoyib",
  9: "Zo'r",
  10: "Durdona",
};

export function StarRating({ movieId }: { movieId: string }) {
  const { value, set } = useUserRating(movieId);
  const [hover, setHover] = useState(0);
  const active = hover || value;

  return (
    <div className="mt-6 overflow-hidden rounded-2xl border border-border bg-card">
      <div className="flex items-center gap-3 px-4 pt-4 sm:px-5">
        <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-[var(--color-gold)]/15">
          <Star className="h-6 w-6 fill-[var(--color-gold)] text-[var(--color-gold)]" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">Sizning bahoyingiz</p>
          <p className="truncate text-xs text-muted-foreground">
            {active ? LABELS[active] : "Raqamni bosib baholang"}
          </p>
        </div>
        <div className="flex shrink-0 items-baseline gap-0.5 tabular-nums">
          <span className="text-2xl font-bold text-[var(--color-gold)]">{active || "—"}</span>
          <span className="text-xs text-muted-foreground">/10</span>
        </div>
      </div>

      <div className="grid grid-cols-10 gap-1 px-4 py-4 sm:px-5" onMouseLeave={() => setHover(0)}>
        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => {
          const on = n <= active;
          return (
            <button
              key={n}
              type="button"
              onMouseEnter={() => setHover(n)}
              onClick={() => set(value === n ? 0 : n)}
              aria-label={`${n} ball`}
              className={`aspect-square rounded-lg text-xs font-bold tabular-nums transition-all active:scale-90 sm:text-sm ${
                on
                  ? "bg-[var(--color-gold)] text-background shadow-[0_0_12px_-2px_var(--color-gold)]"
                  : "bg-secondary text-muted-foreground hover:bg-accent"
              }`}
            >
              {n}
            </button>
          );
        })}
      </div>

      {value > 0 && (
        <div className="flex items-center justify-between border-t border-border bg-secondary/40 px-4 py-2.5 sm:px-5">
          <span className="text-xs text-muted-foreground">Bahoyingiz saqlandi</span>
          <button
            type="button"
            onClick={() => set(0)}
            className="inline-flex items-center gap-1 rounded-full border border-border px-3 py-1 text-xs font-medium text-muted-foreground transition-colors hover:border-destructive hover:text-destructive"
          >
            <X className="h-3 w-3" /> Bekor qilish
          </button>
        </div>
      )}
    </div>
  );
}
