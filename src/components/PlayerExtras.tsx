import { useState } from "react";
import { ArrowRight, Maximize, Timer } from "lucide-react";
import { parseTimeInput } from "@/lib/time";

/** Vaqt kiritish (masalan 12:30) va to'liq oynaga o'tish — bitta ixcham panel. */
export function PlayerExtras({
  onSeek,
  onFullscreen,
}: {
  onSeek: (seconds: number) => void;
  onFullscreen: () => void;
}) {
  const [value, setValue] = useState("");
  const [error, setError] = useState(false);

  const go = () => {
    const secs = parseTimeInput(value);
    if (secs == null) {
      setError(true);
      return;
    }
    setError(false);
    onSeek(secs);
  };

  return (
    <div className="mt-3">
      <div className="flex items-center gap-2 rounded-2xl border border-border bg-card p-1.5">
        <div
          className={`flex min-w-0 flex-1 items-center gap-2 rounded-xl bg-secondary pl-3 pr-1 transition-colors ${
            error ? "ring-1 ring-destructive" : "focus-within:ring-1 focus-within:ring-primary"
          }`}
        >
          <Timer className="h-4 w-4 shrink-0 text-muted-foreground" />
          <input
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
              setError(false);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                go();
              }
            }}
            inputMode="numeric"
            placeholder="Vaqtga o'tish: 12:30"
            aria-label="Ko'rish vaqtini kiriting"
            className="min-w-0 flex-1 bg-transparent py-2.5 text-sm outline-none placeholder:text-muted-foreground"
          />
          <button
            type="button"
            onClick={go}
            aria-label="Shu vaqtdan boshlash"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-primary text-primary-foreground transition-transform active:scale-90"
          >
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
        <button
          type="button"
          onClick={onFullscreen}
          aria-label="To'liq oyna"
          className="inline-flex h-11 shrink-0 items-center gap-2 rounded-xl bg-secondary px-3 text-sm font-semibold transition-colors hover:bg-accent"
        >
          <Maximize className="h-4 w-4" />
          <span className="hidden sm:inline">To'liq oyna</span>
        </button>
      </div>
      {error && (
        <p className="mt-1.5 pl-2 text-xs text-destructive">Format: 90, 1:30 yoki 1:20:05</p>
      )}
    </div>
  );
}
