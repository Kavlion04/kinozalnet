import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, ListVideo, Play } from "lucide-react";
import { listEpisodes, type EpisodeDTO } from "@/lib/episodes.functions";
import { VideoPlayer } from "@/components/VideoPlayer";
import { YouTubePlayer } from "@/components/YouTubePlayer";
import { Button } from "@/components/ui/button";

/** Serial qismlari: pleyer + qismlar ro'yxati, pleyerdan chiqmasdan almashtirish. */
export function EpisodesSection({
  movieId,
  title,
  poster,
}: {
  movieId: string;
  title: string;
  poster?: string | null;
}) {
  const { data: eps = [] } = useQuery({
    queryKey: ["episodes", movieId],
    queryFn: () => listEpisodes({ data: { movie_id: movieId } }) as Promise<EpisodeDTO[]>,
    staleTime: 60_000,
  });
  const storeKey = `series-last:${movieId}`;
  const [currentId, setCurrentId] = useState<string | null>(null);
  const seasons = useMemo(() => Array.from(new Set(eps.map((e) => e.season))), [eps]);
  const [season, setSeason] = useState<number | null>(null);

  useEffect(() => {
    if (!eps.length || currentId) return;
    const saved = localStorage.getItem(storeKey);
    const start = eps.find((e) => e.id === saved) ?? eps[0]!;
    setCurrentId(start.id);
    setSeason(start.season);
  }, [eps, currentId, storeKey]);

  if (!eps.length) return null;

  const idx = Math.max(0, eps.findIndex((e) => e.id === currentId));
  const ep = eps[idx]!;
  const multi = seasons.length > 1;
  const activeSeason = season ?? ep.season;
  const label = (e: EpisodeDTO) => (multi ? `${e.season}-fasl ${e.episode_number}-qism` : `${e.episode_number}-qism`);

  const pick = (e: EpisodeDTO) => {
    setCurrentId(e.id);
    setSeason(e.season);
    localStorage.setItem(storeKey, e.id);
  };
  const prev = eps[idx - 1];
  const next = eps[idx + 1];

  return (
    <section className="mt-12" aria-label="Qismlar">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-2xl">{label(ep)}</h2>
          {ep.title && <p className="text-sm text-muted-foreground">{ep.title}</p>}
        </div>
        <span className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
          <ListVideo className="h-4 w-4" /> {eps.length} ta qism
        </span>
      </div>

      {ep.video_url ? (
        <VideoPlayer
          key={ep.id}
          movieId={`${movieId}-ep-${ep.id}`}
          src={ep.video_url}
          subtitles={ep.subtitles_url}
          poster={poster}
          title={`${title} — ${label(ep)}`}
        />
      ) : ep.full_youtube_id ? (
        <YouTubePlayer
          key={ep.id}
          videoId={ep.full_youtube_id}
          title={`${title} — ${label(ep)}`}
          storageId={`movie:${movieId}:ep:${ep.id}`}
        />
      ) : (
        <div className="flex aspect-video items-center justify-center rounded-2xl border border-border bg-card text-sm text-muted-foreground">
          Bu qismning videosi tez orada qo'shiladi.
        </div>
      )}

      <div className="mt-3 flex items-center justify-between gap-2">
        <Button variant="outline" size="sm" disabled={!prev} onClick={() => prev && pick(prev)}>
          <ChevronLeft className="h-4 w-4" /> Oldingi
        </Button>
        <Button size="sm" disabled={!next} onClick={() => next && pick(next)}>
          Keyingi qism <ChevronRight className="h-4 w-4" />
        </Button>
      </div>

      {multi && (
        <div className="mt-6 flex gap-2 overflow-x-auto pb-1">
          {seasons.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSeason(s)}
              className={`shrink-0 rounded-full border px-4 py-1.5 text-sm transition ${
                s === activeSeason
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-secondary hover:bg-accent"
              }`}
            >
              {s}-fasl
            </button>
          ))}
        </div>
      )}

      <div className="mt-4 grid grid-cols-4 gap-2 sm:grid-cols-6 lg:grid-cols-10">
        {eps
          .filter((e) => e.season === activeSeason)
          .map((e) => {
            const active = e.id === ep.id;
            return (
              <button
                key={e.id}
                type="button"
                onClick={() => pick(e)}
                aria-current={active ? "true" : undefined}
                title={e.title ?? label(e)}
                className={`group relative flex h-12 items-center justify-center rounded-lg border text-sm font-semibold transition ${
                  active
                    ? "border-primary bg-primary text-primary-foreground shadow-[var(--shadow-glow)]"
                    : "border-border bg-card hover:border-primary/60 hover:bg-accent"
                }`}
              >
                {active ? <Play className="mr-1 h-3.5 w-3.5 fill-current" /> : null}
                {e.episode_number}
              </button>
            );
          })}
      </div>
    </section>
  );
}
