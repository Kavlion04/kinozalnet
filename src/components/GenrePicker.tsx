import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Check, ChevronDown, Plus, X } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { listGenres } from "@/lib/movies.functions";

/** Janrlarni ro'yxatdan tanlash (bir nechtasini) — kerak bo'lsa yangisini yozib qo'shish mumkin. */
export function GenrePicker({
  value,
  onChange,
}: {
  value: string[];
  onChange: (v: string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const { data: genres = [] } = useQuery({
    queryKey: ["genres"],
    queryFn: () => listGenres() as Promise<string[]>,
  });

  const all = Array.from(new Set([...genres, ...value])).sort();
  const term = q.trim().toLowerCase();
  const shown = term ? all.filter((g) => g.toLowerCase().includes(term)) : all;
  const canAdd = term && !all.some((g) => g.toLowerCase() === term);

  const toggle = (g: string) =>
    onChange(value.includes(g) ? value.filter((x) => x !== g) : [...value, g]);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="flex min-h-10 w-full items-center gap-1.5 rounded-lg border border-input bg-background px-3 py-1.5 text-left text-sm outline-none focus:border-primary"
        >
          <span className="flex min-w-0 flex-1 flex-wrap gap-1">
            {value.length === 0 ? (
              <span className="py-0.5 text-muted-foreground">Janrlarni tanlang</span>
            ) : (
              value.map((g) => (
                <span
                  key={g}
                  className="inline-flex items-center gap-1 rounded-md bg-primary/15 px-2 py-0.5 text-xs font-medium text-primary"
                >
                  {g}
                  <X
                    className="h-3 w-3 cursor-pointer"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggle(g);
                    }}
                  />
                </span>
              ))
            )}
          </span>
          <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-(--radix-popover-trigger-width) min-w-64 p-2">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Janr qidirish yoki yangisini yozish..."
          className="mb-2 w-full rounded-md border border-input bg-background px-2.5 py-2 text-sm outline-none focus:border-primary"
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              if (canAdd) {
                onChange([...value, q.trim()]);
                setQ("");
              } else if (shown[0]) toggle(shown[0]);
            }
          }}
        />
        <div className="max-h-60 overflow-y-auto">
          {canAdd && (
            <button
              type="button"
              onClick={() => {
                onChange([...value, q.trim()]);
                setQ("");
              }}
              className="flex w-full items-center gap-2 rounded-md px-2 py-2 text-sm text-primary hover:bg-accent"
            >
              <Plus className="h-4 w-4" /> "{q.trim()}" qo'shish
            </button>
          )}
          {shown.map((g) => {
            const on = value.includes(g);
            return (
              <button
                key={g}
                type="button"
                onClick={() => toggle(g)}
                className="flex w-full items-center gap-2 rounded-md px-2 py-2 text-sm hover:bg-accent"
              >
                <span
                  className={`grid h-4 w-4 place-items-center rounded border ${
                    on ? "border-primary bg-primary text-primary-foreground" : "border-input"
                  }`}
                >
                  {on && <Check className="h-3 w-3" />}
                </span>
                {g}
              </button>
            );
          })}
          {shown.length === 0 && !canAdd && (
            <p className="px-2 py-3 text-center text-xs text-muted-foreground">Janr topilmadi</p>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

/** Davomiylik: soat va daqiqa alohida. */
export function DurationInput({
  hours,
  minutes,
  onChange,
}: {
  hours: string;
  minutes: string;
  onChange: (v: { hours: string; minutes: string }) => void;
}) {
  const cls =
    "w-full min-w-0 rounded-lg border border-input bg-background py-2 pl-3 pr-12 text-sm outline-none focus:border-primary";
  return (
    <div className="grid grid-cols-2 gap-2">
      <label className="relative">
        <input
          type="number"
          min={0}
          max={15}
          inputMode="numeric"
          placeholder="0"
          aria-label="Soat"
          value={hours}
          onChange={(e) => onChange({ hours: e.target.value, minutes })}
          className={cls}
        />
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
          soat
        </span>
      </label>
      <label className="relative">
        <input
          type="number"
          min={0}
          max={59}
          inputMode="numeric"
          placeholder="0"
          aria-label="Daqiqa"
          value={minutes}
          onChange={(e) => onChange({ hours, minutes: e.target.value })}
          className={cls}
        />
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
          daq
        </span>
      </label>
    </div>
  );
}
