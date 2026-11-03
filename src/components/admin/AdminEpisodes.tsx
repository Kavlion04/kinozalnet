import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Check, ListVideo, LoaderCircle, Pencil, Plus, Trash2, Upload, X } from "lucide-react";
import {
  deleteEpisode,
  listEpisodes,
  saveEpisode,
  type EpisodeDTO,
} from "@/lib/episodes.functions";
import { guessEpisodeNumber, uploadMediaResumable } from "@/lib/upload-media";

const inputCls =
  "w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus:border-primary";

type Draft = {
  id?: string;
  season: string;
  episode_number: string;
  title: string;
  video_url: string;
  full_youtube_id: string;
};

/** Serial qismlarini boshqarish: ko'plab videoni birdan yuklash, tahrirlash, o'chirish. */
export function AdminEpisodes({ movieId, movieTitle }: { movieId: string; movieTitle: string }) {
  const qc = useQueryClient();
  const list = useServerFn(listEpisodes);
  const save = useServerFn(saveEpisode);
  const remove = useServerFn(deleteEpisode);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [queue, setQueue] = useState<{ name: string; pct: number; done: boolean }[]>([]);
  const [season, setSeason] = useState("1");

  const qk = ["episodes", movieId];
  const { data: eps = [], isPending } = useQuery({
    queryKey: qk,
    queryFn: () => list({ data: { movie_id: movieId } }) as Promise<EpisodeDTO[]>,
  });

  const saveM = useMutation({
    mutationFn: (d: Draft) =>
      save({
        data: {
          id: d.id,
          movie_id: movieId,
          season: Number(d.season) || 1,
          episode_number: Number(d.episode_number),
          title: d.title.trim() || null,
          video_url: d.video_url.trim() || null,
          full_youtube_id: d.full_youtube_id.trim() || null,
        },
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk });
      setDraft(null);
      setError(null);
    },
    onError: (e: Error) => setError(e.message),
  });

  const delM = useMutation({
    mutationFn: (id: string) => remove({ data: { id } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk }),
  });

  const nextNumber = (s: number) =>
    eps.filter((e) => e.season === s).reduce((mx, e) => Math.max(mx, e.episode_number), 0) + 1;

  /** Bir nechta videoni tanlash — har biri navbatdagi qism bo'ladi. */
  const bulkUpload = async (files: FileList) => {
    setError(null);
    const s = Number(season) || 1;
    const sorted = Array.from(files).sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { numeric: true }),
    );
    let fallback = nextNumber(s);
    const used = new Set(eps.filter((e) => e.season === s).map((e) => e.episode_number));
    const plan = sorted.map((f) => {
      let n = guessEpisodeNumber(f.name);
      if (n == null || used.has(n)) {
        while (used.has(fallback)) fallback++;
        n = fallback;
      }
      used.add(n);
      return { file: f, n };
    });
    setQueue(plan.map((p) => ({ name: `${p.n}-qism · ${p.file.name}`, pct: 0, done: false })));
    for (let i = 0; i < plan.length; i++) {
      const { file, n } = plan[i]!;
      try {
        const path = await uploadMediaResumable(file, `episodes/${movieId}`, (pct) =>
          setQueue((q) => q.map((x, j) => (j === i ? { ...x, pct } : x))),
        );
        await save({
          data: { movie_id: movieId, season: s, episode_number: n, video_url: path },
        });
        setQueue((q) => q.map((x, j) => (j === i ? { ...x, pct: 100, done: true } : x)));
        qc.invalidateQueries({ queryKey: qk });
      } catch (e) {
        setError(`${file.name}: ${(e as Error).message}`);
        break;
      }
    }
  };

  const uploading = queue.some((q) => !q.done) && !error;
  const multiSeason = new Set(eps.map((e) => e.season)).size > 1;

  return (
    <div className="mt-3 space-y-3 rounded-xl border border-border bg-background/60 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="inline-flex items-center gap-2 text-sm font-semibold">
          <ListVideo className="h-4 w-4 text-primary" /> {movieTitle} — {eps.length} ta qism
        </p>
        <button
          type="button"
          onClick={() =>
            setDraft({
              season,
              episode_number: String(nextNumber(Number(season) || 1)),
              title: "",
              video_url: "",
              full_youtube_id: "",
            })
          }
          className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-semibold hover:bg-accent"
        >
          <Plus className="h-3.5 w-3.5" /> Bitta qism
        </button>
      </div>

      <div className="grid gap-2 sm:grid-cols-[100px_1fr]">
        <label className="text-xs text-muted-foreground">
          Fasl
          <input
            type="number"
            min={1}
            value={season}
            onChange={(e) => setSeason(e.target.value)}
            className={`${inputCls} mt-1`}
          />
        </label>
        <label
          className={`flex cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-border px-3 py-4 text-center text-xs hover:border-primary/60 hover:bg-accent/50 ${
            uploading ? "pointer-events-none opacity-60" : ""
          }`}
        >
          <Upload className="h-5 w-5 text-muted-foreground" />
          <span className="font-medium">Bir nechta qism videosini birdan tanlang</span>
          <span className="text-[11px] text-muted-foreground">
            Fayl nomidagi raqam qism raqami bo'ladi (masalan, 05.mp4 → 5-qism)
          </span>
          <input
            type="file"
            accept="video/*"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files?.length) void bulkUpload(e.target.files);
              e.target.value = "";
            }}
          />
        </label>
      </div>

      {queue.length > 0 && (
        <ul className="space-y-1.5">
          {queue.map((q, i) => (
            <li key={i} className="text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate">{q.name}</span>
                <span className="shrink-0 text-muted-foreground">
                  {q.done ? <Check className="h-3.5 w-3.5 text-primary" /> : `${q.pct}%`}
                </span>
              </div>
              <span className="mt-1 block h-1 overflow-hidden rounded-full bg-secondary">
                <span className="block h-full bg-primary transition-all" style={{ width: `${q.pct}%` }} />
              </span>
            </li>
          ))}
        </ul>
      )}

      {draft && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveM.mutate(draft);
          }}
          className="grid gap-2 rounded-lg border border-border bg-card p-3 sm:grid-cols-2"
        >
          <input
            type="number"
            min={1}
            placeholder="Fasl"
            value={draft.season}
            onChange={(e) => setDraft({ ...draft, season: e.target.value })}
            className={inputCls}
          />
          <input
            type="number"
            min={1}
            required
            placeholder="Qism raqami *"
            value={draft.episode_number}
            onChange={(e) => setDraft({ ...draft, episode_number: e.target.value })}
            className={inputCls}
          />
          <input
            placeholder="Qism nomi (ixtiyoriy)"
            value={draft.title}
            onChange={(e) => setDraft({ ...draft, title: e.target.value })}
            className={inputCls}
          />
          <input
            placeholder="YouTube ID (ixtiyoriy)"
            value={draft.full_youtube_id}
            onChange={(e) => setDraft({ ...draft, full_youtube_id: e.target.value })}
            className={inputCls}
          />
          <input
            placeholder="Video havolasi yoki yo'li (episodes/... yoki https://...)"
            value={draft.video_url}
            onChange={(e) => setDraft({ ...draft, video_url: e.target.value })}
            className={`${inputCls} sm:col-span-2`}
          />
          <div className="flex gap-2 sm:col-span-2">
            <button
              type="submit"
              disabled={saveM.isPending}
              className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"
            >
              {saveM.isPending ? "Saqlanmoqda..." : "Saqlash"}
            </button>
            <button
              type="button"
              onClick={() => setDraft(null)}
              className="rounded-lg border border-border px-4 py-2 text-sm hover:bg-accent"
            >
              Bekor qilish
            </button>
          </div>
        </form>
      )}

      {error && (
        <p className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          {error}
        </p>
      )}

      {isPending ? (
        <p className="inline-flex items-center gap-2 text-xs text-muted-foreground">
          <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> Yuklanmoqda...
        </p>
      ) : eps.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          Hali qism yo'q. Videolarni yuqoridan tanlang yoki Telegram botga izohi bilan yuboring
          (masalan, "{movieTitle} 1").
        </p>
      ) : (
        <ul className="grid gap-1.5 sm:grid-cols-2">
          {eps.map((e) => (
            <li
              key={e.id}
              className="flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2"
            >
              <span className="min-w-0 flex-1 truncate text-sm">
                <b>{multiSeason ? `${e.season}-fasl ${e.episode_number}` : e.episode_number}-qism</b>
                {e.title ? ` · ${e.title}` : ""}
                <span className="ml-2 text-[11px] text-muted-foreground">
                  {[e.video_url && "video", e.full_youtube_id && "YouTube", e.has_telegram && "Telegram"]
                    .filter(Boolean)
                    .join(" · ") || "video yo'q"}
                </span>
              </span>
              <button
                type="button"
                aria-label="Tahrirlash"
                onClick={() =>
                  setDraft({
                    id: e.id,
                    season: String(e.season),
                    episode_number: String(e.episode_number),
                    title: e.title ?? "",
                    video_url: e.video_url ?? "",
                    full_youtube_id: e.full_youtube_id ?? "",
                  })
                }
                className="rounded-md p-1.5 hover:bg-accent"
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                aria-label="O'chirish"
                onClick={() => {
                  if (confirm(`${e.episode_number}-qism o'chirilsinmi?`)) delM.mutate(e.id);
                }}
                className="rounded-md p-1.5 text-destructive hover:bg-destructive/10"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <button
        type="button"
        onClick={() => setQueue([])}
        className={`${queue.length && !uploading ? "" : "hidden"} inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground`}
      >
        <X className="h-3 w-3" /> Yuklash ro'yxatini tozalash
      </button>
    </div>
  );
}
