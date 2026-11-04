import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Gauge,
  LoaderCircle,
  Maximize,
  Minimize,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Subtitles,
  Volume2,
  VolumeX,
} from "lucide-react";
import { getMediaUrl } from "@/lib/media.functions";
import { saveProgress } from "@/lib/user-data.functions";
import { useAuth } from "@/hooks/useAuth";
import { useImageUrl } from "@/components/SafeImage";

const fmt = (s: number) => {
  if (!Number.isFinite(s)) return "0:00";
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = Math.floor(s % 60);
  return h > 0
    ? `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`
    : `${m}:${String(sec).padStart(2, "0")}`;
};

const SPEEDS = [0.75, 1, 1.25, 1.5, 2];

/** Premium HTML5 player: resume, subtitles, speed, keyboard shortcuts, progress sync. */
export function VideoPlayer({
  movieId,
  src,
  subtitles,
  poster,
  title,
}: {
  movieId: string;
  src: string;
  subtitles?: string | null;
  poster?: string | null;
  title: string;
}) {
  const posterUrl = useImageUrl(poster);
  const key = `video-progress:${movieId}`;
  const { user } = useAuth();
  const ref = useRef<HTMLVideoElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [speed, setSpeed] = useState(1);
  const [subsOn, setSubsOn] = useState(false);
  const [resumeAt, setResumeAt] = useState<number | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [buffering, setBuffering] = useState(true);
  const [speedOpen, setSpeedOpen] = useState(false);
  const hideTimer = useRef<number | null>(null);

  const pokeControls = useCallback(() => {
    setControlsVisible(true);
    if (hideTimer.current) window.clearTimeout(hideTimer.current);
    hideTimer.current = window.setTimeout(() => {
      const el = ref.current;
      if (el && !el.paused) setControlsVisible(false);
    }, 2500);
  }, []);

  useEffect(() => {
    const onFs = () => {
      const on = !!document.fullscreenElement;
      setIsFullscreen(on);
      // Telefonda to'liq ekranda yotiq holatga o'tkazish (qo'llab-quvvatlansa)
      const o = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
      if (on) o?.lock?.("landscape").catch(() => {});
      else o?.unlock?.();
    };
    document.addEventListener("fullscreenchange", onFs);
    return () => {
      document.removeEventListener("fullscreenchange", onFs);
      if (hideTimer.current) window.clearTimeout(hideTimer.current);
    };
  }, []);

  const { data: video } = useQuery({
    queryKey: ["media", src],
    queryFn: () => getMediaUrl({ data: { path: src } }),
    staleTime: 1000 * 60 * 60,
  });
  const { data: subs } = useQuery({
    queryKey: ["media", subtitles],
    queryFn: () => getMediaUrl({ data: { path: subtitles! } }),
    enabled: !!subtitles,
    staleTime: 1000 * 60 * 60,
  });

  useEffect(() => {
    const saved = parseFloat(localStorage.getItem(key) || "0");
    if (Number.isFinite(saved) && saved > 15) setResumeAt(saved);
  }, [key]);

  const persist = useCallback(
    (pos: number, dur: number) => {
      localStorage.setItem(key, String(Math.floor(pos)));
      if (user) {
        saveProgress({
          data: { movie_id: movieId, position_seconds: pos, duration_seconds: dur || null },
        }).catch(() => {});
      }
    },
    [key, movieId, user],
  );

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const id = window.setInterval(() => {
      if (!el.paused && el.currentTime > 5) persist(el.currentTime, el.duration);
    }, 5000);
    const onLeave = () => persist(el.currentTime, el.duration);
    window.addEventListener("beforeunload", onLeave);
    return () => {
      window.clearInterval(id);
      window.removeEventListener("beforeunload", onLeave);
      onLeave();
    };
  }, [persist, video?.url]);

  const toggle = () => {
    const el = ref.current;
    if (!el) return;
    if (el.paused) void el.play();
    else el.pause();
  };
  const seek = (delta: number) => {
    const el = ref.current;
    if (el) el.currentTime = Math.max(0, Math.min(el.duration || 0, el.currentTime + delta));
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (e.code === "Space") {
        e.preventDefault();
        toggle();
      } else if (e.code === "ArrowRight") seek(10);
      else if (e.code === "ArrowLeft") seek(-10);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (video && !video.url) {
    return (
      <div className="rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground">
        Video hozircha mavjud emas.
      </div>
    );
  }

  const jumpTo = (secs: number) => {
    const el = ref.current;
    if (!el) return;
    el.currentTime = Math.max(0, el.duration ? Math.min(el.duration, secs) : secs);
    void el.play();
  };
  const goFullscreen = () => {
    const vid = ref.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null;
    const box = wrapRef.current as (HTMLDivElement & { requestFullscreen?: () => Promise<void> }) | null;
    if (document.fullscreenElement) {
      void document.exitFullscreen();
      return;
    }
    if (vid?.webkitEnterFullscreen && !document.fullscreenEnabled) {
      // iOS Safari: element fullscreen unsupported — native video fullscreen
      vid.webkitEnterFullscreen();
      return;
    }
    if (box?.requestFullscreen) {
      box.requestFullscreen().catch(() => vid?.webkitEnterFullscreen?.());
    } else {
      vid?.webkitEnterFullscreen?.();
    }
  };

  return (
    <div>
      <div
        ref={wrapRef}
        className={`group relative overflow-hidden bg-black ${
          isFullscreen
            ? "flex h-full w-full items-center justify-center"
            : "rounded-2xl border border-border shadow-[var(--shadow-poster)]"
        } ${
          controlsVisible ? "" : "cursor-none"
        }`}
        onMouseMove={pokeControls}
        onTouchStart={pokeControls}
        onMouseEnter={pokeControls}
        onClick={pokeControls}
      >
      <video
        ref={ref}
        src={video?.url ?? undefined}
        poster={posterUrl}
        playsInline
        preload="metadata"
        controlsList="nodownload"
        className={isFullscreen ? "h-full w-full bg-black object-contain" : "aspect-video w-full bg-black"}
        onClick={toggle}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
        onLoadStart={() => setBuffering(true)}
        onWaiting={() => setBuffering(true)}
        onSeeking={() => setBuffering(true)}
        onCanPlay={() => setBuffering(false)}
        onPlaying={() => setBuffering(false)}
        onSeeked={() => setBuffering(false)}
        crossOrigin="anonymous"
      >
        {subs?.url && (
          <track kind="subtitles" srcLang="uz" label="O'zbekcha" src={subs.url} default={subsOn} />
        )}
      </video>

      {(buffering || !video) && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center bg-black/30">
          <div className="flex flex-col items-center gap-2 text-white">
            <LoaderCircle className="h-12 w-12 animate-spin text-primary" />
            <span className="px-6 text-center text-xs font-medium text-white/80">
              Kino yuklanmoqda... Taxminan 2 daqiqa, ozroq kutib turing
            </span>
          </div>
        </div>
      )}

      {resumeAt !== null && (
        <button
          type="button"
          onClick={() => {
            const el = ref.current;
            if (el) {
              el.currentTime = resumeAt;
              void el.play();
            }
            setResumeAt(null);
          }}
          className="absolute left-4 top-4 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground shadow-[var(--shadow-glow)]"
        >
          {fmt(resumeAt)} dan davom etish
        </button>
      )}

      <div
        className={`absolute inset-x-0 bottom-0 space-y-2 bg-gradient-to-t from-black via-black/80 to-transparent px-3 pb-3 pt-10 transition-opacity duration-300 sm:px-4 ${
          controlsVisible || !playing ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
      >
        <input
          type="range"
          min={0}
          max={duration || 0}
          step={0.5}
          value={time}
          aria-label="Vaqt"
          onChange={(e) => {
            const el = ref.current;
            if (el) el.currentTime = Number(e.target.value);
          }}
          className="h-1.5 w-full cursor-pointer accent-[var(--color-primary)]"
        />
        <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 text-white">
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={toggle}
              aria-label="O'ynatish"
              className="rounded p-2 hover:bg-white/10"
            >
              {playing ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5" />}
            </button>
            <button
              type="button"
              onClick={() => seek(-10)}
              aria-label="10s orqaga"
              className="rounded p-2 hover:bg-white/10"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => seek(10)}
              aria-label="10s oldinga"
              className="rounded p-2 hover:bg-white/10"
            >
              <RotateCw className="h-4 w-4" />
            </button>
          </div>
          <span className="min-w-0 truncate text-xs tabular-nums text-white/70">
            {fmt(time)} / {fmt(duration)} — {title}
          </span>
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => {
                const el = ref.current;
                if (el) {
                  el.muted = !el.muted;
                  setMuted(el.muted);
                }
              }}
              aria-label="Ovoz"
              className="rounded p-2 hover:bg-white/10"
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={volume}
              aria-label="Ovoz balandligi"
              onChange={(e) => {
                const v = Number(e.target.value);
                setVolume(v);
                const el = ref.current;
                if (el) {
                  el.volume = v;
                  el.muted = v === 0;
                  setMuted(v === 0);
                }
              }}
              className="hidden h-1 w-16 cursor-pointer accent-[var(--color-primary)] sm:block"
            />
            {subtitles && (
              <button
                type="button"
                onClick={() => {
                  const el = ref.current;
                  const track = el?.textTracks?.[0];
                  if (track) {
                    const on = track.mode !== "showing";
                    track.mode = on ? "showing" : "hidden";
                    setSubsOn(on);
                  }
                }}
                aria-label="Subtitrlar"
                className={`rounded p-2 hover:bg-white/10 ${subsOn ? "text-primary" : ""}`}
              >
                <Subtitles className="h-4 w-4" />
              </button>
            )}
            <div className="relative">
              <button
                type="button"
                onClick={() => setSpeedOpen((o) => !o)}
                aria-label="Tezlik"
                className="inline-flex items-center gap-1 rounded-md bg-white/10 px-2 py-1.5 text-xs font-semibold tabular-nums hover:bg-white/20"
              >
                <Gauge className="h-3.5 w-3.5" />
                {speed}x
              </button>
              {speedOpen && (
                <div className="absolute bottom-full right-0 mb-2 w-28 overflow-hidden rounded-xl border border-white/10 bg-black/90 py-1 shadow-2xl backdrop-blur">
                  <p className="px-3 pb-1 pt-1.5 text-[10px] font-semibold uppercase tracking-wider text-white/50">
                    Tezlik
                  </p>
                  {SPEEDS.map((sp) => (
                    <button
                      key={sp}
                      type="button"
                      onClick={() => {
                        setSpeed(sp);
                        if (ref.current) ref.current.playbackRate = sp;
                        setSpeedOpen(false);
                      }}
                      className={`flex w-full items-center justify-between px-3 py-1.5 text-sm hover:bg-white/10 ${
                        sp === speed ? "text-primary" : "text-white"
                      }`}
                    >
                      {sp === 1 ? "Oddiy" : `${sp}x`}
                      {sp === speed && <span className="h-1.5 w-1.5 rounded-full bg-primary" />}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={goFullscreen}
              aria-label="To'liq ekran"
              className="rounded p-2 hover:bg-white/10"
            >
              {isFullscreen ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </div>
    </div>
      {(buffering || !video) && !playing && (
        <p className="mt-3 flex items-center gap-2 rounded-xl border border-border bg-card px-4 py-3 text-sm text-muted-foreground">
          <LoaderCircle className="h-4 w-4 shrink-0 animate-spin text-primary" />
          Kino yuklanishi 2 daqiqagacha vaqt talab etadi, iltimos ozroq kutib turing.
        </p>
      )}
    </div>
  );
}
