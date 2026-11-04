import { useEffect, useState } from "react";
import { Film } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

/** Upgrade TMDB thumbnails to a sharp size suited for where they're shown. */
function sharpen(url: string, kind: "poster" | "backdrop") {
  const m = url.match(/^(https?:\/\/image\.tmdb\.org\/t\/p\/)([^/]+)(\/.+)$/i);
  if (!m) return { src: url, srcSet: undefined as string | undefined };
  const [, base, , path] = m;
  if (kind === "backdrop") {
    return { src: `${base}w1280${path}`, srcSet: `${base}w780${path} 780w, ${base}w1280${path} 1280w, ${base}original${path} 1920w` };
  }
  return { src: `${base}w500${path}`, srcSet: `${base}w342${path} 342w, ${base}w500${path} 500w, ${base}w780${path} 780w` };
}

/** Imzolangan havolalar keshi (yo'l -> {url, muddati}). */
const signedCache = new Map<string, { url: string; exp: number }>();

async function signPoster(path: string): Promise<string | null> {
  const key = path.replace(/^\/+/, "");
  const hit = signedCache.get(key);
  if (hit && hit.exp > Date.now() + 60_000) return hit.url;
  const { data } = await supabase.storage.from("posters").createSignedUrl(key, 60 * 60);
  const url = data?.signedUrl ?? null;
  if (url) signedCache.set(key, { url, exp: Date.now() + 55 * 60_000 });
  return url;
}

export function SafeImage({
  src,
  alt,
  label,
  className,
  fallbackClassName,
  loading = "lazy",
  showIcon = true,
  kind = "poster",
  sizes,
}: {
  src?: string | null;
  alt: string;
  label?: string | null;
  className?: string;
  fallbackClassName?: string;
  loading?: "lazy" | "eager";
  showIcon?: boolean;
  kind?: "poster" | "backdrop";
  sizes?: string;
}) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [resolved, setResolved] = useState<string | null>(null);

  const raw = typeof src === "string" ? src.trim() : "";
  const isHttp = /^https?:\/\//i.test(raw);
  // "posters/..." yoki oddiy yo'l — storage'dan imzolangan havola olinadi
  const storagePath = !isHttp && raw ? raw.replace(/^posters\/+/, "") : null;

  useEffect(() => {
    setFailed(false);
    setLoaded(false);
    setResolved(null);
    if (!storagePath) return;
    let alive = true;
    void signPoster(storagePath).then((url) => {
      if (alive) setResolved(url);
    });
    return () => {
      alive = false;
    };
  }, [storagePath]);

  const finalSrc = isHttp ? raw : resolved;
  const usable = Boolean(finalSrc) && !failed;

  if (!usable) {
    return (
      <div
        className={`flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-secondary to-card px-3 text-center ${fallbackClassName ?? ""}`}
        aria-label={alt}
        role="img"
      >
        {showIcon && <Film className="h-6 w-6 text-muted-foreground" />}
        {label && <span className="line-clamp-2 text-xs text-muted-foreground">{label}</span>}
      </div>
    );
  }

  const { src: s, srcSet } = sharpen(finalSrc!, kind);
  return (
    <img
      src={s}
      srcSet={srcSet}
      sizes={sizes ?? (kind === "backdrop" ? "100vw" : "(max-width: 640px) 45vw, 220px")}
      alt={alt}
      loading={loading}
      decoding="async"
      fetchPriority={loading === "eager" ? "high" : "auto"}
      onLoad={() => setLoaded(true)}
      onError={() => setFailed(true)}
      className={`${className ?? ""} object-center transition-opacity duration-500 ${loaded ? "" : "opacity-0"}`}
    />
  );
}

/** Rasm manzilini qaytaradi: https havola o'zi, storage yo'li esa imzolangan havolaga aylanadi. */
export function useImageUrl(src?: string | null): string | undefined {
  const raw = typeof src === "string" ? src.trim() : "";
  const isHttp = /^https?:\/\//i.test(raw);
  const storagePath = !isHttp && raw ? raw.replace(/^posters\/+/, "") : null;
  const [resolved, setResolved] = useState<string | null>(null);
  useEffect(() => {
    setResolved(null);
    if (!storagePath) return;
    let alive = true;
    void signPoster(storagePath).then((url) => alive && setResolved(url));
    return () => {
      alive = false;
    };
  }, [storagePath]);
  return isHttp ? raw : (resolved ?? undefined);
}
