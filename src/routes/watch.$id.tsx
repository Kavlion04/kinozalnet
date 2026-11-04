import { useEffect } from "react";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useSuspenseQuery, queryOptions } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { VideoPlayer } from "@/components/VideoPlayer";
import { YouTubePlayer } from "@/components/YouTubePlayer";
import { EpisodesSection } from "@/components/EpisodesSection";
import { getMovie, type MovieDTO } from "@/lib/movies.functions";

const movieQO = (id: string) =>
  queryOptions({
    queryKey: ["movie", id],
    queryFn: () => getMovie({ data: { id } }) as Promise<MovieDTO | null>,
  });

/** Yengil, to'liq ekranli pleyer — Telegram ichida (Mini App) ochiladi. */
export const Route = createFileRoute("/watch/$id")({
  loader: async ({ context, params }) => {
    if (!/^[0-9a-f-]{36}$/i.test(params.id)) throw notFound();
    const movie = await context.queryClient.ensureQueryData(movieQO(params.id));
    if (!movie) throw notFound();
    return { movie };
  },
  head: ({ loaderData }) => {
    const m = loaderData?.movie;
    const title = m ? `${m.title} — tomosha qilish | Kinozal` : "Tomosha qilish — Kinozal";
    const description = m?.description?.slice(0, 155) ?? "Kinozal'da kinoni onlayn tomosha qiling.";
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { name: "robots", content: "noindex" },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "video.movie" },
        { name: "twitter:card", content: "summary" },
      ],
      scripts: [{ src: "https://telegram.org/js/telegram-web-app.js" }],
    };
  },
  component: WatchPage,
});

function WatchPage() {
  const { id } = Route.useParams();
  const { data: movie } = useSuspenseQuery(movieQO(id));

  useEffect(() => {
    const tg = (window as any).Telegram?.WebApp;
    try {
      tg?.ready?.();
      tg?.expand?.();
    } catch {
      /* Telegram tashqarisida — e'tiborsiz */
    }
  }, []);

  if (!movie) return null;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="mx-auto max-w-5xl px-3 py-4">
        <div className="mb-3 flex items-center gap-3">
          <Link
            to="/movie/$id"
            params={{ id: movie.id }}
            className="rounded-full border border-border p-2 hover:bg-accent"
            aria-label="Kino sahifasi"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <h1 className="truncate text-lg font-semibold">{movie.title}</h1>
        </div>

        {movie.video_url ? (
          <VideoPlayer
            movieId={movie.id}
            src={movie.video_url}
            subtitles={movie.subtitles_url}
            poster={movie.backdrop_url ?? movie.poster_url}
            title={movie.title}
          />
        ) : movie.full_youtube_id ? (
          <YouTubePlayer
            videoId={movie.full_youtube_id}
            title={`${movie.title} — to'liq kino`}
            storageId={`movie:${movie.id}:full`}
          />
        ) : null}
        <EpisodesSection
          movieId={movie.id}
          title={movie.title}
          poster={movie.backdrop_url ?? movie.poster_url}
        />

        {movie.description && (
          <p className="mt-4 text-sm leading-relaxed text-muted-foreground">{movie.description}</p>
        )}
      </div>
    </div>
  );
}
